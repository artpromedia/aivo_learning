/**
 * Wave 1 lesson sources — Grade 1 & Grade 2 Social-Emotional Learning (Harmony).
 * Covers all 30 Grade 1 & Grade 2 SEL skills in `k12w1-sel-k-8` and `sel-k12-depth`.
 *
 * Trauma-informed & CASEL authoring commitments:
 *   - A learner's own feeling is NEVER graded as wrong; every feeling is welcomed
 *     as real, honest information. Keyed checks ask learners to recognize body or
 *     story clues, choose safe/fair strategies, or identify perspectives.
 *   - Spoken words, signing, gestures, picture cards, writing, and AAC devices
 *     are honored equally throughout every lesson.
 *   - Read-aloud friendly, never timed, zero speed pressure, and grounded in warm
 *     everyday Grade 1–2 classroom, playground, and home moments.
 */
export const lessons = {
  // ─────────────────────────────── GRADE 1 ───────────────────────────────

  "aivo.sel.1.invite-lone-peer": {
    materials: "playground picture cards, an invite symbol card, and small wooden people figures",
    teach:
      "Have you ever noticed a classmate sitting by themselves while other kids are playing nearby? Spotting someone who is alone is a superpower of kindness. There are three easy ways to invite a friend in: you can use your words and ask, 'Would you like to join us?', you can smile and wave them over while pointing to an open spot, or you can hold up an invite symbol card or tap 'Come play' on an AAC board. And remember, if a classmate says 'No thanks, I want to rest,' that is completely okay too—we smile and let them know they can join anytime later.",
    guided: {
      prompt:
        "During recess, Maya and her friends are drawing a chalk zoo while Leo sits alone on the low brick wall watching quietly. What is a welcoming way for Maya to invite Leo?",
      choices: [
        "Walk over, hand Leo a piece of chalk, and ask if he wants to draw an animal",
        "Tell Leo from across the yard that all the good chalk colors are already taken",
        "Turn away so Leo does not notice that Maya saw him sitting on the wall",
      ],
      correct: 0,
      hint: "Think about a friendly move that makes space for Leo and shows he is truly welcome.",
    },
    practice: {
      prompt:
        "In the quiet reading corner, Sam stands beside the bookshelf watching Priya and Mateo build a puzzle, and Priya wants to welcome him without shouting across the room. Which move fits best?",
      choices: [
        "Whisper to Mateo that there are only enough pieces for two builders",
        "Smile, wave Sam over, and pat the open cushion beside the puzzle mat",
        "Keep staring down at the puzzle pieces until Sam walks to another center",
      ],
      correct: 1,
    },
    sort: {
      prompt: "Match each everyday school scene to the kind inviting move that fits it best.",
      pairs: [
        ["Classmate sitting on the bench near a chalk game", "Wave them over and offer a piece of chalk"],
        ["Friend watching quietly by the open reading rug", "Pat an open spot and show the Come Read card"],
        ["New student standing near two kids tossing a soft ball", "Ask if they would like a turn catching"],
        ["Classmate says 'No thanks, I want quiet time right now'", "Smile kindly and say 'Okay, join anytime later'"],
      ],
    },
    check: {
      prompt:
        "At the art table, Nora notices Eli sitting by himself, so she holds up her 'Come play' symbol card and scoots her chair over. Why is Nora's move an effective invitation?",
      choices: [
        "She waited for the teacher to tell Eli where to sit before making space",
        "She made Eli promise to draw the exact same picture as hers",
        "She noticed he was alone and used a clear symbol plus open space to welcome him",
      ],
      correct: 2,
    },
    reteach:
      "Let's practice inviting with our wooden figures, one gentle step at a time. Step one is Look: scan the rug or playground to notice if someone is standing or sitting off by themselves. Step two is Pick Your Invite: choose spoken words, a friendly wave-over gesture, or a 'Come play' card. Step three is Make Room: scoot over or offer a block, crayon, or ball so they know there is space for them. Even a tiny wave can brighten a classmate's whole afternoon.",
    transfer: {
      setting: "in the cafeteria",
      prompt:
        "At lunch, Zara sees a new classmate, Devon, holding his tray and looking up and down the crowded benches while Zara's table has an open seat. What can Zara do?",
      choices: [
        "Put her lunchbox on the empty seat so nobody bumps her elbow",
        "Wave Devon over and point to the empty spot beside her",
        "Wait until lunch ends before saying hello to Devon in the hallway",
      ],
      correct: 1,
    },
    show: {
      prompt:
        "Look at the playground scene showing three kids playing hopscotch while one classmate sits alone near the fence. Which choice shows inviting the lone classmate in?",
      choices: [
        "Ask, gesture, or show a symbol card inviting them to play",
        "Play louder near the fence so the classmate can watch the jumps from afar",
        "Move the hopscotch game to the other side of the yard where fewer people sit",
      ],
      correct: 0,
      rubric: {
        what: "noticing a peer who is alone and offering a welcoming invitation using words, a gesture, or a symbol card",
        notYet: "Stays focused only on the existing group and does not notice or gesture toward the classmate sitting alone.",
        partly: "Notices the lone peer after an adult cue and offers an invitation with a brief prompt or reminder.",
        yes: "Independently notices the peer who is alone and offers a clear invitation using words, a wave-over gesture, or a symbol card.",
      },
    },
  },

  "aivo.sel.1.split-partner-task": {
    materials: "two-step partner task cards, colored job tokens, and classroom table-cleanup supplies",
    teach:
      "When two classmates share a job, the job goes smoothly when both partners split the steps instead of one person doing everything or both grabbing the same tool. Look at Hana and Omar watering our classroom plants using a two-step task card. Step one is carrying the small water pitcher, and step two is pouring gently into the soil. Hana puts her green token on step one, and Omar puts his blue token on step two. Each partner finishes their own part, and together the whole plant shelf gets watered.",
    guided: {
      prompt:
        "Tessa and Malik need to make a weather poster with six picture cards. Step one is spreading glue on the back of each card, and step two is pressing each card onto the poster. How should they split this job?",
      choices: [
        "Tessa does both the gluing and the pressing while Malik watches from across the room",
        "Both partners pull on the single glue stick at the same time to finish faster",
        "One partner puts glue on the backs while the other presses each card onto the poster",
      ],
      correct: 2,
      hint: "Look at the two separate steps on the card so each partner has a clear part to do.",
    },
    practice: {
      prompt:
        "Chloe and Ben have a two-step cleanup card for the block rug: Step 1 is gathering loose blocks from the rug, and Step 2 is stacking blocks neatly inside the bin. Chloe already placed her token on Step 1. What is Ben's part?",
      choices: [
        "Stacking the blocks neatly inside the bin after Chloe gathers them",
        "Moving Chloe's token off Step 1 so he can do both cleanup steps himself",
        "Leaving the block rug to read a book while Chloe finishes alone",
      ],
      correct: 0,
    },
    sort: {
      prompt: "Match each two-person classroom job to a fair split where both partners do a step.",
      pairs: [
        ["Wiping the watercolor table", "One wipes with a damp sponge; one dries with a towel"],
        ["Setting out snack napkins", "One counts the napkins; one places one at each chair"],
        ["Building a domino trail", "One hands dominoes over; one stands them in a line"],
        ["Returning picture books", "One carries the book basket; one slides books onto the shelf"],
      ],
    },
    check: {
      prompt:
        "During a partner puzzle, Sofia grabs all the edge pieces and tells Amir to sit back and watch until she finishes. What change would turn this into a real split partner job?",
      choices: [
        "Asking Amir to clean a different table while Sofia builds the whole puzzle",
        "Using the task card so one partner finds edge pieces while the other connects them",
        "Putting the puzzle back in the box without letting either partner try",
      ],
      correct: 1,
    },
    reteach:
      "Let's try the 'One for You, One for Me' job mat together. Place the two-step card right between you and your partner. Point to Step 1 and put one partner's token on it. Point to Step 2 and put the other partner's token on it. Now each person knows their exact job without bumping hands! When both steps are done, give each other a friendly nod or thumbs-up for teamwork.",
    transfer: {
      setting: "in the school garden",
      prompt:
        "Out in the raised garden bed, Owen and Lily have one packet of bean seeds and one small hand trowel to plant a row. How can they share the work fairly?",
      choices: [
        "Owen digs every hole and drops every seed while Lily holds the empty packet",
        "Lily pours the whole seed packet into one big hole before Owen starts",
        "One partner pokes the small soil holes while the other drops a seed into each hole",
      ],
      correct: 2,
    },
    show: {
      prompt:
        "A two-step task card for making a class welcome banner says: Step 1 trace the letters, Step 2 color the border shapes. Which choice shows partners splitting the task and each completing a part?",
      choices: [
        "Both partners start coloring over the letters at the exact same spot",
        "One partner traces the letters while the other colors the border",
        "One partner completes the entire welcome banner alone so the colors match",
      ],
      correct: 1,
      rubric: {
        what: "splitting a two-step task between partners using a task card and completing their own step",
        notYet: "Attempts to do every step alone or steps back while the partner completes the entire task.",
        partly: "Identifies who does each step after an adult prompt, or completes their step with a reminder to wait for their partner's part.",
        yes: "Points to or states who does each step on the task card with a partner and completes their own step to finish together.",
      },
    },
  },

  "aivo.sel.1.words-not-grabbing": {
    materials: "three communication cards ('Stop', 'My turn', 'Help please'), a marker caddy, and conflict picture cards",
    teach:
      "When a classmate takes something we are still using or bumps into our space, our hands can feel ready to grab or push right away. Those upset feelings are real, and we can keep everybody safe by letting our words, signs, or symbol cards speak instead of our hands! Practice our three power cards: 'Stop' when someone is in your space, 'My turn' when you are still using an item, and 'Help please' when you need a grown-up. Watch Kai drawing a dinosaur: when a neighbor reaches for his green marker, Kai keeps his hands down, shows 'My turn', and says he will share when he finishes.",
    guided: {
      prompt:
        "Rosa is stacking wooden arches on the rug when a classmate begins pushing pieces off her tower. Keeping her hands safe at her sides, which taught phrase or symbol card fits first?",
      choices: [
        "Say 'All done' and toss the wooden arches across the rug",
        "Say, sign, or show the 'Stop' card calmly and clearly",
        "Grab the classmate's arm tightly to pull them backward",
      ],
      correct: 1,
      hint: "Which of our three cards tells someone clearly to pause when they are touching your things or your space?",
    },
    practice: {
      prompt:
        "Noah waited patiently at the swing line until his classmate hopped off, and another child steps right in front of Noah to climb on. Which safe communication move fits Noah's moment?",
      choices: [
        "Push the child's shoulder off the swing seat right away",
        "Throw his jacket onto the swing so nobody else can sit down",
        "Keep his hands down and say, sign, or press 'My turn'",
      ],
      correct: 2,
    },
    sort: {
      prompt: "Match each tricky school conflict to the taught word or symbol card that fits best.",
      pairs: [
        ["Someone keeps poking your elbow while waiting in line", "Stop"],
        ["A classmate lifts up the glue stick you were just using", "My turn"],
        ["Two kids cannot agree on the last kickball after talking", "Help please"],
        ["Someone leans right over your wet painting", "Stop"],
      ],
    },
    check: {
      prompt:
        "Mei taps her 'My turn' AAC button when a table partner takes her scissors, yet the partner still holds onto them. What is Mei's safest next move?",
      choices: [
        "Tap or show 'Help please' to ask a grown-up",
        "Yank the scissors right back out of her partner's hand",
        "Hide her partner's notebook under the table to get even",
      ],
      correct: 0,
    },
    reteach:
      "Let's rehearse our calm 'Hands Safe, Show the Card' move when nothing is upsetting at all. First, park your hands safely in your lap or at your sides. Next, tap the card that matches: 'Stop' protects your body and space, 'My turn' protects what you are using or waiting for, and 'Help please' brings a trusted adult when words alone did not fix it. Speaking, signing, or pressing a symbol card all count as strong, safe communication!",
    transfer: {
      setting: "at home with a sibling",
      prompt:
        "Playing a board game on the living-room rug, Ezra's younger sister reaches across to take his game mover before his turn finishes. What can Ezra do instead of grabbing her hand?",
      choices: [
        "Keep his hands still and say 'My turn' calmly",
        "Sweep the whole game board off the rug so nobody can keep playing",
        "Pinch his sister's wrist until she drops the game mover",
      ],
      correct: 0,
    },
    show: {
      prompt:
        "Look at the picture where a classmate reaches across the desk and picks up a child's blue marker right mid-drawing. Which response shows using taught words or symbols instead of hands?",
      choices: [
        "Snatching the blue marker back and shouting across the table",
        "Pushing the classmate's chair backward so they cannot reach the caddy",
        "Keeping hands safe and saying, signing, or showing 'Stop' or 'My turn'",
      ],
      correct: 2,
      rubric: {
        what: "using taught words, signs, or symbol cards ('stop', 'my turn', 'help please') instead of grabbing or pushing during a conflict",
        notYet: "Reaches out to grab or push during a conflict role-play without attempting to use a taught phrase or symbol card.",
        partly: "Uses a taught phrase or symbol card after an adult pauses the conflict and points to the communication board.",
        yes: "Keeps hands safe and independently says, signs, or selects the fitting word or symbol card ('stop', 'my turn', 'help please').",
      },
    },
  },

  "aivo.sel.1.explain-class-rule": {
    materials: "class agreement picture cards and two sorting mats labeled 'Keeps us safe' and 'Makes it fair'",
    teach:
      "Class agreements are promises our whole room makes together so everyone feels comfortable and respected. Every agreement has a clear reason! Some agreements keep our bodies safe—like using walking feet inside so nobody slips or bumps heads near the cubbies. Other agreements make things fair—like taking turns on the classroom tablet so every friend gets a chance. When we understand why an agreement exists, it is much easier to care about following it.",
    guided: {
      prompt:
        "Our class agreement says, 'One voice speaks at a time during morning meeting.' Does this agreement mainly keep bodies safe, or make things fair so everyone can be heard?",
      choices: [
        "It keeps our sneakers clean while sitting on the meeting rug",
        "It makes circle time fair so every classmate is heard",
        "It makes morning meeting end early right before snack time",
      ],
      correct: 1,
      hint: "Think about what happens when five voices talk at once—can anyone hear their friend's turn?",
    },
    practice: {
      prompt:
        "Our hallway agreement says, 'Walk in line with space between bodies.' What could go wrong if nobody followed this agreement on the way to lunch?",
      choices: [
        "Classmates could trip on heels or bump each other",
        "The lunchroom would run out of applesauce cups before our turn",
        "Nobody in our class would remember what day of the week it is",
      ],
      correct: 0,
    },
    sort: {
      prompt: "Sort each class agreement under whether it mainly keeps people safe or makes things fair.",
      pairs: [
        ["Carry scissors pointing down at your side", "Keeps us safe"],
        ["Share the sand timer at the listening station", "Makes it fair"],
        ["Keep all four chair legs resting on the floor", "Keeps us safe"],
        ["Rotate who gets to be line leader each day", "Makes it fair"],
      ],
    },
    check: {
      prompt:
        "At recess, our class agreed that everyone who wants to play kickball gets a turn to kick before anyone kicks twice. How does this agreement help our class?",
      choices: [
        "It keeps the kickball from rolling across the paved sidewalk",
        "It guarantees the exact same team scores every single point",
        "It keeps the game fair so every child gets included",
      ],
      correct: 2,
    },
    reteach:
      "Let's play 'What If That Rule Disappeared?' Pick up one agreement card, such as 'Push in your chair when you stand up.' Picture a classroom where nobody pushed in their chairs—walking between tables would turn into a giant obstacle course where someone could trip! That tells us the chair agreement belongs on the 'Keeps us safe' mat. Every class rule protects our safety or our fairness.",
    transfer: {
      setting: "in the school library",
      prompt:
        "A sign near the library shelves says, 'Return books with the spine facing out and put them in the right bin.' How does this agreement make the library fair for everyone?",
      choices: [
        "The next classmate who wants that book can find it easily",
        "The bookshelves become heavier so they do not slide",
        "Only Grade 1 students are allowed to check out picture books",
      ],
      correct: 0,
    },
    show: {
      prompt:
        "Look at the class agreement card: 'Wash hands with soap before snack time.' Which answer clearly tells why this agreement helps our classroom?",
      choices: [
        "It makes the sink counter look clean and shiny during afternoon recess",
        "It gives everyone an extra chance to splash soap bubbles on friends",
        "It keeps us safe and healthy by washing germs off hands",
      ],
      correct: 2,
      rubric: {
        what: "explaining how a class agreement keeps people safe or makes things fair and naming what could happen without it",
        notYet: "Names a rule without connecting it to safety, fairness, or what could happen without it.",
        partly: "Sorts a rule under 'keeps us safe' or 'makes it fair' with a cue, or gives a partial reason without an example.",
        yes: "Independently places class agreements under 'keeps us safe' or 'makes it fair' and tells or shows a clear reason or example.",
      },
    },
  },

  "aivo.sel.1.name-problem-first": {
    materials: "a two-column 'Problem First / Fix Next' mat, problem picture cards, and fix picture cards",
    teach:
      "When something goes sideways during the day, it can be tempting to shout or grab a random fix right away. Stopping to name the problem first is like switching on a flashlight so everyone can see what actually needs fixing! Watch Ava at the reading table: her water cup tips near a book. Step one is naming the problem out loud or on a picture card: 'Water spilled near the book.' Only after naming the problem does Ava pick Step two, the fix: 'Move the book and wipe with paper towels.'",
    guided: {
      prompt:
        "Ravi's pencil tip snaps right in the middle of writing a letter to his grandma. Before picking a fix, which sentence names the problem first?",
      choices: [
        "My pencil tip broke and cannot write right now",
        "I should sharpen my pencil at the wall sharpener",
        "I will ask my table neighbor to borrow a marker",
      ],
      correct: 0,
      hint: "Remember: a problem tells what went wrong right now, not the action you will take to solve it.",
    },
    practice: {
      prompt:
        "Elena and Theo put together nineteen pieces of a twenty-piece zoo puzzle, and one corner spot is still blank. What should they say or point to FIRST before choosing a fix?",
      choices: [
        "Put the whole puzzle away and switch to blocks",
        "Ask the teacher to buy a brand-new zoo puzzle",
        "One corner piece of our zoo puzzle is missing",
      ],
      correct: 2,
    },
    sort: {
      prompt: "Sort each classroom card into whether it names the problem first or offers a fix.",
      pairs: [
        ["My sneaker lace came untied in the hallway", "Names the problem"],
        ["Step to the side and ask a grown-up to help tie it", "Offers a fix"],
        ["Both partners want the only yellow paintbrush right now", "Names the problem"],
        ["Trade turns with the yellow brush every two minutes", "Offers a fix"],
      ],
    },
    check: {
      prompt:
        "At the math center, two classmates start arguing and Leo shouts 'Give me the dice!' without naming what happened. Why does naming the problem first help them?",
      choices: [
        "It lets the louder person keep all the math dice on their side",
        "Both kids see what went wrong so they pick a fitting fix",
        "It skips over the math game so neither partner has to finish",
      ],
      correct: 1,
    },
    reteach:
      "Touch the left side of our mat first: that yellow box says 'What is the problem?' Keep your hand on the yellow box until you can say or show what got stuck, spilled, lost, or bumped. Only then slide your hand across to the green box that says 'Pick a fix.' Problem first, fix second—just like putting socks on before sneakers!",
    transfer: {
      setting: "at the lunch table",
      prompt:
        "In the cafeteria, Priya opens her lunchbox and sees her applesauce cup with no spoon inside. Which choice names the problem before picking a fix?",
      choices: [
        "Walk over to the lunch helper to ask for a plastic spoon",
        "I have applesauce to eat, and I do not have a spoon",
        "Trade the applesauce cup for a friend's crackers",
      ],
      correct: 1,
    },
    show: {
      prompt:
        "Look at the picture of a library book with a torn corner page and three cards underneath. Which card goes into the 'Step 1: Name the Problem' box?",
      choices: [
        "A page in this library book has a rip at the corner",
        "Bring clear book tape to the teacher's desk",
        "Set the book gently inside the Book Hospital basket",
      ],
      correct: 0,
      rubric: {
        what: "stating or showing what the problem is before choosing a fix and sorting problem cards from fix cards",
        notYet: "Jumps directly to a fix or an unrelated detail without identifying the problem in the scenario.",
        partly: "Identifies the problem after an adult points to the 'Problem First' column, or sorts one scenario accurately.",
        yes: "Independently names, signs, or selects the problem before choosing a fix and sorts problem and fix cards accurately.",
      },
    },
  },

  "aivo.sel.1.predict-two-outcomes": {
    materials: "a forked-road choice mat, Pip the Fox puppet, and choice-and-outcome picture cards",
    teach:
      "Every time a character faces two choices, it is like standing where a walking trail splits into two paths—each path leads somewhere different! Watch Pip the Fox wanting a turn with a friend's dump truck. Path A is asking, 'May I have a turn when you finish?' What happens next? Pip's friend feels respected and passes the truck next. Path B is snatching the truck away. What happens next? Pip's friend feels upset and the game stops. Guessing what happens next for both choices helps us see which path is kind and safe.",
    guided: {
      prompt:
        "Pip the Fox's tall block tower tumbles down, and Pip feels frustrated. Choice A is taking a slow breath and building a wider base. Choice B is kicking the fallen blocks across the rug. What is most likely to happen next if Pip picks Choice B?",
      choices: [
        "The blocks will stack themselves back into an even taller castle",
        "Pip's classmates will cheer and hand Pip extra wooden blocks",
        "A flying block could bump someone and leave a bigger mess",
      ],
      correct: 2,
      hint: "Picture the very next second in your head if blocks go sliding across the rug near other kids.",
    },
    practice: {
      prompt:
        "In our story, Maya accidentally drops a marker tray near the door right before recess line-up. Choice A is stepping over the markers to line up. Choice B is asking a classmate to help scoop them back into the bin. What is likely to happen next with Choice B?",
      choices: [
        "The markers roll into the hallway where everyone slips on them",
        "The floor is safe to walk on and both kids line up calmly",
        "The markers dry out immediately while sitting inside the bin",
      ],
      correct: 1,
    },
    sort: {
      prompt: "Match each story character's choice to the outcome that is most likely to happen next.",
      pairs: [
        ["Wait your turn behind a classmate at the water fountain", "Everyone gets a safe, calm drink of water"],
        ["Push past the child at the front of the water line", "Someone gets bumped and feelings get hurt"],
        ["Click the cap tightly back onto the glue stick", "The glue stays soft and ready for tomorrow's art"],
        ["Leave the glue stick wide open on the desk overnight", "The glue dries hard and stops sticking"],
      ],
    },
    check: {
      prompt:
        "While a classmate reads a story softly, Sam weighs two choices: Choice A is listening quietly, and Choice B is drumming loudly on his desk. Which answer accurately predicts BOTH outcomes?",
      choices: [
        "Choice A lets everyone hear; Choice B makes it hard to listen",
        "Choice A stops the story early; Choice B makes the reader's voice louder",
        "Both Choice A and Choice B lead to the exact same quiet reading time",
      ],
      correct: 0,
    },
    reteach:
      "Let's use our two-window 'If... Then...' board like movie directors! Put Choice A in the top window and imagine the very next scene of the movie. Now put Choice B in the bottom window and imagine THAT next scene. Looking at both outcomes side by side shows us how choices ripple outward to our materials, our friends, and ourselves.",
    transfer: {
      setting: "getting ready for recess",
      prompt:
        "After a rainstorm, Mateo sees a deep muddy puddle right beside the swings while wearing cloth sneakers. Choice A is walking around the puddle's dry edge. Choice B is leaping into the middle of the puddle. What will likely happen next if Mateo picks Choice A?",
      choices: [
        "His socks will soak through before he even reaches the swings",
        "The playground will close immediately for the rest of the week",
        "His sneakers stay dry and comfortable while he plays on the swings",
      ],
      correct: 2,
    },
    show: {
      prompt:
        "In a picture book, Nora sees her classmate drop a whole stack of flashcards in the hall. Choice A is stepping past them without pausing. Choice B is kneeling down to help gather the cards. Which outcome matches Choice B?",
      choices: [
        "The flashcards scatter farther down the hall under everyone's boots",
        "The classmate feels supported and the cards are back in their box much sooner",
        "Nora loses her own backpack while picking up the flashcards",
      ],
      correct: 1,
      rubric: {
        what: "predicting what happens next for each of two choices a story character could make",
        notYet: "Repeats the choice card or picks an unrelated event without connecting it to what each choice would cause.",
        partly: "Predicts a realistic outcome for one of the two choices and needs a cue to predict the second choice's outcome.",
        yes: "Tells, signs, or matches a realistic next outcome for each of two choices a character faces.",
      },
    },
  },

  "casel.g1.self_awareness.body_clues": {
    materials: "laminated body outline mats, colored dot stickers, and feeling-word picture cards",
    teach:
      "Before our brain even picks a feeling word, our body often sends us helpful signals! Every single feeling is welcome—feelings are simply messages, never bad or good. When Eli feels mad, his fists might squeeze tight and his cheeks feel warm. When Eli feels worried, his tummy might flutter like butterflies and his heart thumps fast. When Eli feels excited, his legs feel bouncy and wiggly. Placing dot stickers on a body outline shows us where feelings live so we can take good care of ourselves.",
    guided: {
      prompt:
        "Right before her turn to share her drawing with the class, Hana notices her heart thumping fast in her chest and butterflies fluttering in her tummy. Which feeling word best matches Hana's body clues?",
      choices: [
        "Sleepy and ready for a nap",
        "Bored with nothing to look at",
        "Worried or nervous about sharing",
      ],
      correct: 2,
      hint: "Think about what a fast heartbeat and a fluttery tummy often signal right before doing something new.",
    },
    practice: {
      prompt:
        "When a classmate accidentally tears Omar's paper airplane, Omar's shoulders rise up tight, his eyebrows squeeze together, and his fingers curl into tight fists. Which feeling do Omar's body clues signal?",
      choices: [
        "Frustrated or mad",
        "Peaceful and relaxed",
        "Silly and giggling",
      ],
      correct: 0,
    },
    sort: {
      prompt: "Match each body clue to the spot on the body outline where it shows up.",
      pairs: [
        ["Tight fists and squeezed palms", "Hands"],
        ["Fast thumping heartbeat", "Chest"],
        ["Fluttery butterfly feeling", "Tummy"],
        ["Wiggly, bouncy knees ready to hop", "Legs"],
      ],
    },
    check: {
      prompt:
        "Tessa is resting on the reading rug with loose, dropped shoulders, slow steady breaths, and soft open hands. Which feeling word best fits Tessa's body clues right now?",
      choices: [
        "Startled and jumpy",
        "Furious and heated",
        "Calm and settled",
      ],
      correct: 2,
    },
    reteach:
      "Let's do a gentle head-to-toe check on our paper body outline—remember, every person's body can send slightly different clues, and all of them are okay! Put one sticker on the hands for tight fists, one on the chest for a fast heartbeat, one on the tummy for butterflies, and one on the legs for wiggly bounces. Noticing our body clues early is like hearing a friendly weather report for our feelings.",
    transfer: {
      setting: "in a waiting room",
      prompt:
        "Sitting in the dentist's waiting room for his checkup, Malik notices his toes tapping nonstop and his tummy feeling tight and wiggly. What are Malik's body clues telling him?",
      choices: [
        "His body is showing clues that he feels completely sleepy",
        "His body is sending clues that he feels nervous or worried",
        "His body is showing that he forgot how to sit in a chair",
      ],
      correct: 1,
    },
    show: {
      prompt:
        "Look at the body outline with bright stickers placed on clenched fists, tight lifted shoulders, and hot cheeks. Which feeling word matches these pictured body clues?",
      choices: [
        "Mad or frustrated",
        "Calm and peaceful",
        "Proud and smiling",
      ],
      correct: 0,
      rubric: {
        what: "marking on a body outline where a feeling shows up and matching described body clues to fitting feeling words",
        notYet: "Places stickers randomly on the outline without connecting body parts to feelings or matching body clues to words.",
        partly: "Marks one accurate body-clue spot or matches a body clue to its feeling word with one guiding hint.",
        yes: "Independently marks where named feelings show up on a body outline and matches body clues to fitting feeling words.",
      },
    },
  },

  "aivo.sel.1.choose-strength-card": {
    materials: "four illustrated strength cards (Building, Drawing, Remembering, Helping) and classroom work-sample photos",
    teach:
      "A strength is something you enjoy doing well or something you have practiced that helps you and others. Every learner has their own special mix of strengths, and every strength matters! Look at our four cards: Building, Drawing, Remembering, and Helping. When Chloe shows a photo of the tall wooden arch she balanced on the rug, that matches Building. When Ben remembers every friend's favorite library book, that matches Remembering. You can choose any strength card that feels true for you and share a real moment you used it.",
    guided: {
      prompt:
        "Sofia brings a sketchbook page filled with colorful birds and tiny nests she sketched carefully during art time. Which strength card matches Sofia's work sample?",
      choices: [
        "Drawing",
        "Remembering",
        "Building",
      ],
      correct: 0,
      hint: "Look closely at what Sofia made on her sketchbook page with crayons and pencils.",
    },
    practice: {
      prompt:
        "A classroom photo shows Amir holding the door open and carrying an extra basket of mittens for a classmate whose arms are full. Which strength card fits Amir's action?",
      choices: [
        "Drawing",
        "Helping",
        "Building",
      ],
      correct: 1,
    },
    sort: {
      prompt: "Match each everyday classroom work sample or action to the strength card it shows.",
      pairs: [
        ["Stacking wooden arches into a sturdy bridge", "Building"],
        ["Recalling the exact order of our morning schedule", "Remembering"],
        ["Sketching a colorful map of the school garden", "Drawing"],
        ["Showing a new classmate where the cubbies belong", "Helping"],
      ],
    },
    check: {
      prompt:
        "Owen chose the 'Remembering' strength card because it fits him well. Which real example best shows Owen's strength in action?",
      choices: [
        "Recalling every step of our plant-watering routine",
        "Painting a bright yellow sun with wide brushstrokes on easel paper",
        "Taping two cardboard boxes together into a shiny robot costume",
      ],
      correct: 0,
    },
    reteach:
      "Let's spread our four strength cards face up—Building, Drawing, Remembering, and Helping. Hold up one work sample or photo and ask, 'What are the child's hands or mind doing right here?' Pairing a strength card with a real drawing, photo, or story shows how that strength shines in real life. And remember, no strength is better than another—each one helps our classroom grow!",
    transfer: {
      setting: "at home on Saturday",
      prompt:
        "At home on a rainy Saturday, Lily balances sofa cushions, cardboard tubes, and blanket clips to construct a sturdy reading fort that stays standing all afternoon. Which strength card matches what Lily did?",
      choices: [
        "Helping",
        "Remembering",
        "Building",
      ],
      correct: 2,
    },
    show: {
      prompt:
        "Kai chose the 'Helping' strength card to clip onto his cubby because he loves looking out for classmates. Which photo goes beside his card to show that strength in action?",
      choices: [
        "A photo of Kai stacking tall wooden towers by himself on the rug",
        "A photo of Kai helping a friend gather spilled puzzle pieces",
        "A photo of Kai drawing a detailed sailboat in his art notebook",
      ],
      correct: 1,
      rubric: {
        what: "choosing a fitting strength card (building, drawing, remembering, helping) and linking it to a real example or work sample",
        notYet: "Picks a strength card without connecting it to a matching work sample, drawing, or real-life example.",
        partly: "Chooses a strength card and points to a matching work sample or tells an example after one adult prompt.",
        yes: "Independently selects a strength card that fits and shows or tells a clear example or work sample of that strength in action.",
      },
    },
  },

  "aivo.sel.1.wider-feeling-words": {
    materials: "a daily check-in feelings board with photo cards for frustrated, worried, proud, and calm",
    teach:
      "Most of us already know happy, sad, and mad, and those are wonderful words! Adding four more exact feeling words—frustrated, worried, proud, and calm—helps friends and teachers understand our hearts even better. Every single feeling on our check-in board is completely welcome—no feeling is ever wrong to have. You might feel frustrated when a zipper gets stuck three times, worried when you wonder what a brand-new place will be like, proud when you finish a tricky job you worked hard on, and calm when your body feels peaceful and settled.",
    guided: {
      prompt:
        "Rosa practiced tying her sneakers every single day this week, and today both laces stayed tied in neat bows! She holds up her shoe with a beaming smile. Which exact feeling word best matches Rosa's moment?",
      choices: [
        "Worried",
        "Proud",
        "Frustrated",
      ],
      correct: 1,
      hint: "Which warm feeling word shows up when you worked really hard on something and did it?",
    },
    practice: {
      prompt:
        "Noah tried balancing the last triangle block on his roof four times, and each time it slid right off. He lets out a big sigh and presses his lips together. Which exact feeling word best fits Noah right now?",
      choices: [
        "Calm",
        "Proud",
        "Frustrated",
      ],
      correct: 2,
    },
    sort: {
      prompt: "Match each everyday check-in scenario to the more exact feeling word that fits it.",
      pairs: [
        ["Listening to gentle rain while resting on a soft pillow", "Calm"],
        ["Wondering if your misplaced library book will turn up", "Worried"],
        ["Finishing a detailed painting you worked on all afternoon", "Proud"],
        ["Struggling with a tight glue lid that will not twist open", "Frustrated"],
      ],
    },
    check: {
      prompt:
        "Mei's family is moving into a new house next week, and she keeps asking, 'Will my desk fit? What will the new street sound like?' Which exact feeling word best describes what Mei is experiencing?",
      choices: [
        "Proud",
        "Worried",
        "Relieved",
      ],
      correct: 1,
    },
    reteach:
      "Let's look closely at two pairs of feeling words so they stay super clear! Proud and calm are both comfortable feelings: proud sparkles when you finish something hard, while calm feels soft and quiet like a smooth pond. Frustrated and worried are both heavy feelings: frustrated shows up when something gets stuck right in front of you, while worried asks 'what if?' about something coming up. At morning check-in, any honest feeling word you pick is welcomed with care.",
    transfer: {
      setting: "at morning check-in",
      prompt:
        "Before the school bell rings, Ezra sits on the rug turning pages of his favorite nature book with slow steady breaths and relaxed shoulders. Which card on the check-in board fits Ezra's peaceful moment?",
      choices: [
        "Calm",
        "Frustrated",
        "Surprised",
      ],
      correct: 0,
    },
    show: {
      prompt:
        "Ava worked patiently all week sounding out a brand-new book, and she beams as she closes the back cover after reading the last sentence. Which exact feeling word from the check-in board matches Ava's feeling?",
      choices: [
        "Worried",
        "Calm",
        "Proud",
      ],
      correct: 2,
      rubric: {
        what: "naming or selecting a wider feeling word (frustrated, worried, proud, calm) that fits a check-in or picture scenario",
        notYet: "Uses only general words like happy or mad and does not yet match frustrated, worried, proud, or calm to scenarios.",
        partly: "Matches two of the wider feeling words to picture scenarios or selects one at check-in with an adult cue.",
        yes: "Independently selects, signs, or names frustrated, worried, proud, and calm to match check-ins and picture scenarios.",
      },
    },
  },

  "aivo.sel.1.daily-goal-card": {
    materials: "a morning goal menu board, clip-on goal cards, and an end-of-day check-in chart with 'Done' and 'Try again tomorrow' boxes",
    teach:
      "A daily goal is one small, clear promise we choose for ourselves in the morning. Picking just ONE small goal from our picture or word menu—like 'Put my folder in the bin,' 'Invite a friend to play,' or 'Finish my reading page'—makes it easy to keep in mind all day. We clip our card where we can spot it. At the end of the day, we check honestly and mark 'Done' if we completed it, or 'Try again tomorrow' if we did not finish yet—both marks help us grow!",
    guided: {
      prompt:
        "At morning arrival, Ravi wants to pick one small goal from the menu that he can actually finish during today's school day. Which goal card is the best fit?",
      choices: [
        "Put my reading book back in the basket after quiet reading",
        "Read every single book in the entire school library before lunch",
        "Build a real wooden treehouse on the playground by dismissal",
      ],
      correct: 0,
      hint: "Look for a goal that is small, clear, and doable in one regular school day.",
    },
    practice: {
      prompt:
        "Elena chose the morning goal 'Share my colored pencils with my table partner.' During art time, she handed her partner three colors to use. What should Elena do at end-of-day check-in?",
      choices: [
        "Throw her goal card away without looking at the chart",
        "Pick four brand-new goals to do after the dismissal bell rings",
        "Mark 'Done' on her chart and share how she lent her colored pencils",
      ],
      correct: 2,
    },
    sort: {
      prompt: "Match each part of the daily goal routine to when it happens during the day.",
      pairs: [
        ["Pick one small goal card from the picture menu", "Morning start"],
        ["Keep your goal card clipped where you can notice it", "During the day"],
        ["Mark 'Done' and point to what you completed", "End of the day"],
        ["Mark 'Try again tomorrow' kindly if you ran out of time", "End of the day"],
      ],
    },
    check: {
      prompt:
        "Theo's morning goal was 'Hang up my coat right away,' and today he forgot because he got excited seeing the class caterpillar. What is the honest, helpful step for Theo at the end of the day?",
      choices: [
        "Mark 'Try again tomorrow' honestly and try next morning",
        "Mark 'Done' anyway so his end-of-day chart looks completely full",
        "Decide never to pick another daily goal card from the board",
      ],
      correct: 0,
    },
    reteach:
      "Think of your daily goal like packing one favorite snack: pick ONE small goal you can genuinely finish before dismissal, glance at your card partway through the day to remind yourself, and check it kindly at day's end. Checking 'Try again tomorrow' is never trouble—it simply shows we are being honest scientists of our own learning!",
    transfer: {
      setting: "at home on Saturday",
      prompt:
        "On Saturday morning, Maya wants to choose one small home goal from her family list that she can check off before lunch. Which choice is clear and doable?",
      choices: [
        "Paint all four walls of the living room by herself",
        "Match and fold her own basket of clean socks",
        "Grow a giant pumpkin in the yard before noon",
      ],
      correct: 1,
    },
    show: {
      prompt:
        "At 2:45 PM, Leo looks at his desk: his morning goal card says 'Water the window sprout,' the soil is freshly damp, and his watering cup is empty beside it. What completes Leo's routine?",
      choices: [
        "Water the sprout five more times until the cup overflows",
        "Hide the goal card inside his backpack without marking the chart",
        "Mark 'Done' on the end-of-day chart and point to the watered sprout",
      ],
      correct: 2,
      rubric: {
        what: "selecting one small daily goal from a menu in the morning and honestly marking completion at day's end",
        notYet: "Does not select a goal card from the menu or does not check the goal at the end of the day.",
        partly: "Selects a morning goal or marks the end-of-day chart after an adult reminds them what their goal was.",
        yes: "Independently chooses one small daily goal from the menu and marks done or try-again honestly at day's end while showing what happened.",
      },
    },
  },

  "aivo.sel.1.ten-minute-work-block": {
    materials: "a color-wedge visual timer, a 'Work -> Move Break -> Work' strip, and a movement break choice card",
    teach:
      "Staying with one job for ten minutes feels much calmer when your body knows a planned movement break is built right in! Look at our three-part visual strip: Work first, take one planned movement break in the middle, then come back to finish the work block. The visual timer is never a contest—it is a friendly helper that shows us when our halfway stretch arrives and when it is time to sit back down and keep going.",
    guided: {
      prompt:
        "Sam is drawing a butterfly diagram during his ten-minute work block. Halfway through, the color wedge on his visual timer reaches the yellow star for his planned break. What does Sam do now?",
      choices: [
        "Walk out to the playground for the rest of the morning",
        "Take his one planned movement break beside his desk, then return to his drawing",
        "Put away his paper immediately even though the second half is still left",
      ],
      correct: 1,
      hint: "Look at the middle box on the strip—what comes at the star mark, and what comes right after?",
    },
    practice: {
      prompt:
        "Priya is two minutes into her ten-minute writing block and feels tempted to wander over to look at the toy bins early. Her planned movement break is marked halfway on the visual timer. What helps Priya stick with her plan?",
      choices: [
        "Stay at her writing until the timer hits her break mark",
        "Leave her desk now and skip writing for the rest of the afternoon",
        "Turn the visual timer backward so the break mark disappears",
      ],
      correct: 0,
    },
    sort: {
      prompt: "Match each action to the right part of a ten-minute work block with one planned break.",
      pairs: [
        ["Keep coloring your map while the first green wedge moves", "First work part"],
        ["Stand up for five gentle shoulder stretches at the star mark", "Planned movement break"],
        ["Sit back down and pick up your pencil when the break ends", "Second work part"],
        ["Check off your completed work strip and put tools away", "End of the block"],
      ],
    },
    check: {
      prompt:
        "Mateo just finished his planned halfway movement break of five slow arm circles beside his chair. What comes next on his ten-minute work strip?",
      choices: [
        "Start a brand-new game in the block corner right away",
        "Take three more movement breaks in a row without checking the strip",
        "Return to his seat and finish the second half of his task",
      ],
      correct: 2,
    },
    reteach:
      "Slide your finger slowly across the three boxes on our work strip: Box 1 is green for steady work, Box 2 is a yellow star for your one planned movement break, and Box 3 is green for coming back to finish. You do not have to guess when you get to move—your body can relax because the break is right there on the visual plan!",
    transfer: {
      setting: "doing homework at home",
      prompt:
        "At the kitchen table, Nora sets a ten-minute visual strip for her reading workbook with one halfway wiggle break. She just finished her wiggle break calmly. What should she do next?",
      choices: [
        "Turn on cartoons because she already stood up once",
        "Close the workbook and leave it unfinished on the floor",
        "Sit back down and finish the second part of her reading block",
      ],
      correct: 2,
    },
    show: {
      prompt:
        "Eli has a ten-minute visual timer set for a math puzzle with a planned stretch break at the five-minute mark. Which choice shows Eli following the whole routine?",
      choices: [
        "Leaving his desk every single minute to walk around the carpet",
        "Working to the mark, taking his stretch break, and returning to finish",
        "Staring at the timer without touching his math puzzle until the block ends",
      ],
      correct: 1,
      rubric: {
        what: "staying with one task for a ten-minute visual-timer block, taking one planned movement break at the agreed point, and returning to finish",
        notYet: "Leaves the task repeatedly before the agreed break point or does not return to the task after stepping away.",
        partly: "Stays with the task for part of the block or returns from the planned movement break after two adult reminders.",
        yes: "Stays with the task across the ten-minute visual block, starts the single planned movement break at the agreed point, and returns to finish.",
      },
    },
  },

  "casel.g1.self_management.calm_choice": {
    materials: "a posted 'Notice -> Breathe -> Choose' calming chart and four calm-choice cards (belly breaths, count to five, wall pushes, quiet corner break)",
    teach:
      "When a big feeling washes over us—like feeling upset, overwhelmed, or mad—our feeling is always allowed, AND we have a three-step calming routine to help our bodies settle safely. Step 1 is Notice: check in with your body and name what is happening, like 'My cheeks feel hot and I feel upset.' Step 2 is Breathe: take three slow belly breaths, smelling warm cocoa and blowing gently to cool it down. Step 3 is Choose: pick a calm-down strategy card that fits where you are right now, such as counting to five in your seat or asking for a quiet-corner break.",
    guided: {
      prompt:
        "Zara accidentally rips the edge of her drawing during art and feels her cheeks grow hot. She looks up at the posted 'Notice -> Breathe -> Choose' visual chart. What is Step 1 on the chart?",
      choices: [
        "Run out of the art room before checking in with her body",
        "Crumple the whole paper into a ball and toss it across the floor",
        "Notice her hot cheeks and name or tap that she feels upset",
      ],
      correct: 2,
      hint: "Look at the very first word on the calming chart before taking breaths or picking a tool.",
    },
    practice: {
      prompt:
        "On the quiet library rug, Caleb already noticed his tight jaw and took three slow belly breaths. Now he is on Step 3 ('Choose'). Which calm-down strategy fits a quiet library rug best?",
      choices: [
        "Do loud jumping jacks in the middle of the bookshelves",
        "Slowly squeeze and open his fingers five times in his lap",
        "Shout out loud so everybody stops reading",
      ],
      correct: 1,
    },
    sort: {
      prompt: "Match each calming move to the right step of the Notice-Breathe-Choose routine.",
      pairs: [
        ["Say or tap 'My hands feel tight and I feel mad'", "Step 1: Notice"],
        ["Take three slow breaths in through your nose and out softly", "Step 2: Breathe"],
        ["Count slowly to five on your fingers while sitting in assembly", "Step 3: Choose"],
        ["Show your break card to sit on a cushion when the room is loud", "Step 3: Choose"],
      ],
    },
    check: {
      prompt:
        "On the playground, Hana feels frustrated after missing a kickball catch. She notices her tight tummy and takes three slow belly breaths. What completes her three-step calming routine?",
      choices: [
        "Kick the playground fence until her sneaker lace comes untied",
        "Pick a playground calm tool, like sipping water or resting",
        "Pretend she did not have any upset feeling during recess",
      ],
      correct: 1,
    },
    reteach:
      "Let's trace the three big pictures on our calming chart together! Picture one is an eye for Notice—we check our body kindly without ever judging our feeling. Picture two is a soft cloud for Breathe—slow air tells our heart it is safe. Picture three is a little toolbox for Choose—we pick one strategy that works in the space we are in right now. Notice, Breathe, Choose!",
    transfer: {
      setting: "on the school bus",
      prompt:
        "Riding home on the school bus, Devon feels overwhelmed by loud chatter all around him, and he cannot leave his seat while the bus is moving. After noticing his feeling and taking slow breaths, which calm strategy fits the bus?",
      choices: [
        "Press his palms together gently and count slowly to five",
        "Stand up in the bus aisle to walk toward the back emergency door",
        "Yell louder over the other riders so the whole bus hears him",
      ],
      correct: 0,
    },
    show: {
      prompt:
        "Look at our posted calming chart with its three steps: Notice, Breathe, Choose. Which story shows a classmate running all three steps when upset?",
      choices: [
        "Noticing tight fists, breathing slowly, and trying finger counting",
        "Skipping straight past the chart and hiding under a desk without letting anyone know",
        "Staring at the calm-choice cards while shouting at a table partner",
      ],
      correct: 0,
      rubric: {
        what: "following the posted three-step calming routine (notice, breathe, choose) when upset and trying a fitting strategy",
        notYet: "Does not pause to check the posted routine or try a calming strategy when upset.",
        partly: "Completes one or two steps of the notice-breathe-choose routine after an adult points to the visual chart.",
        yes: "Independently follows all three steps (notice, breathe, choose) from the visual chart and tries the chosen strategy.",
      },
    },
  },

  "aivo.sel.1.decode-common-gestures": {
    materials: "gesture photo cards (open-hand wave, thumbs-up, flat stop hand, quiet finger) and meaning cards",
    teach:
      "People do not only send messages with spoken words—hands and bodies share helpful messages too! Reading common gestures helps us understand friends and grown-ups even across a busy gym or playground. An open hand waving side-to-side usually means 'Hello' or 'Goodbye.' A thumb lifted upward usually means 'Good job,' 'Sounds good,' or 'I am ready.' A flat palm held straight out usually means 'Stop' or 'Wait right there.' When we notice a gesture and respond to it, everyone stays safe and connected.",
    guided: {
      prompt:
        "As Omar walks toward the school crosswalk, the crossing guard smiles and holds one flat open palm straight out facing the students. What does this gesture mean?",
      choices: [
        "Run across the painted street lines right away",
        "Stop and wait on the sidewalk for the signal",
        "Wave both hands high and sit down on the curb",
      ],
      correct: 1,
      hint: "Think about what a flat hand facing straight toward you asks your feet to do.",
    },
    practice: {
      prompt:
        "Across the gym, Coach watches Tessa line up the beanbags neatly and lifts one thumb high in the air with a big smile. What is Coach telling Tessa?",
      choices: [
        "Stop putting the beanbags away immediately",
        "Walk back to the classroom right now",
        "Nice work—you did a great job lining those up",
      ],
      correct: 2,
    },
    sort: {
      prompt: "Match each everyday gesture to what the person usually means by it.",
      pairs: [
        ["Waving an open hand at the classroom door", "Hello or welcome"],
        ["Holding a flat palm straight out toward someone", "Stop or pause"],
        ["Lifting a thumb upward with a warm smile", "Good job or ready"],
        ["Resting one pointer finger gently on closed lips", "Use a quiet voice"],
      ],
    },
    check: {
      prompt:
        "Malik is about to roll a dodgeball to his partner Chloe, and Chloe holds up a flat open hand because her shoelace just came untied. What response fits Chloe's gesture?",
      choices: [
        "Hold the ball and wait until Chloe signals she is ready",
        "Roll the ball right away so the dodgeball game keeps moving",
        "Toss the ball behind Chloe's back while she bends down to tie it",
      ],
      correct: 0,
    },
    reteach:
      "Let's play a friendly mirror game with our three big gestures! Show an open wave side-to-side: that says 'Hi' or 'Bye.' Show a thumbs-up: that says 'Good job' or 'I am ready.' Show a flat palm straight out: that says 'Stop' or 'Pause.' And remember, if a gesture ever feels confusing, it is always okay to ask with words or an AAC card!",
    transfer: {
      setting: "in the music room",
      prompt:
        "During rhythm practice, the music teacher gives a thumbs-up when the shakers start together, and then holds a flat palm up at the end of the song. What should the class do when the flat palm goes up?",
      choices: [
        "Shake the rhythm eggs louder than before",
        "Wave goodbye and walk out the music door",
        "Pause and freeze their shakers quietly",
      ],
      correct: 2,
    },
    show: {
      prompt:
        "At arrival time, Sofia spots her classmate Amir waving an open hand from across the hallway while smiling at her. What does Amir's gesture mean and how can Sofia respond?",
      choices: [
        "Amir is saying hello, so Sofia can wave back or smile",
        "Amir is asking Sofia to stop walking and stay completely frozen",
        "Amir is telling Sofia that the hallway doors are closed today",
      ],
      correct: 0,
      rubric: {
        what: "matching common gestures (wave, thumbs-up, stop hand) to their usual meanings and responding with a fitting action",
        notYet: "Does not connect common gestures like wave, thumbs-up, or stop hand to their usual meanings during matching or role-play.",
        partly: "Matches two common gestures to meaning cards or responds accurately in role-play after one verbal cue.",
        yes: "Independently matches wave, thumbs-up, and stop-hand gestures to their meanings and responds fittingly in role-play.",
      },
    },
  },

  "aivo.sel.1.predict-character-feeling": {
    materials: "a picture book with sticky-note page stops, feeling-face cards, and a magnifying-glass clue pointer",
    teach:
      "Caring friends and strong readers are feeling detectives! Right before we turn a page in a story, we can pause and study the story clues—what just happened to the character, and what the picture shows. Those clues help us predict how the character will probably feel on the next page. For example, if Bear trips and spills his whole berry basket into the stream, the spilled berries are our clue that Bear will likely feel disappointed or sad before we even flip the page!",
    guided: {
      prompt:
        "Pause before we turn the page! Duck spent all morning packing wet sand into a tall sandcastle, and suddenly a giant wave washes the whole tower flat. How will Duck most likely feel on the next page?",
      choices: [
        "Thrilled that the sandcastle vanished",
        "Sleepy and ready for bedtime right on the beach",
        "Disappointed or sad because his hard work washed away",
      ],
      correct: 2,
      hint: "Look at the story clue: Duck worked hard all morning, and then the wave flattened his castle.",
    },
    practice: {
      prompt:
        "Stop at page six! Squirrel opens her front door on her birthday and sees her best friend Hedgehog holding a handmade leaf crown just for her. How will Squirrel probably feel when we turn to page seven?",
      choices: [
        "Angry at Hedgehog for knocking on her door",
        "Happy and surprised by her friend's thoughtful gift",
        "Bored with nothing to do all afternoon",
      ],
      correct: 1,
    },
    sort: {
      prompt: "Match each story event right before the page turn to the feeling the character will likely have next.",
      pairs: [
        ["Frog hears loud thunder booming outside his dark tent", "Scared or worried"],
        ["Bunny climbs all the way to the top of the steep garden hill", "Proud"],
        ["Puppy's favorite squeaky ball rolls under a locked shed", "Disappointed"],
        ["Kitten curls up on a warm sunlit blanket after lunch", "Calm"],
      ],
    },
    check: {
      prompt:
        "In a bedtime story, Owl misplaces his glasses right before the nighttime star show and cannot see the sky. You predict Owl will feel worried. Which story clue best supports your prediction?",
      choices: [
        "Owl's feathers are speckled brown and white",
        "The story takes place in a tall pine forest",
        "Owl cannot see the star show without his missing glasses",
      ],
      correct: 2,
    },
    reteach:
      "Let's use our two-step Detective Pause every time we see a sticky note on a page! First, point to the picture or sentence and ask, 'What event just happened to this character?' Second, pick a feeling-face card that fits that event before turning the page. Then flip the page together to check your detective work!",
    transfer: {
      setting: "at family storytime",
      prompt:
        "Reading at home before bed, Lily pauses on a page where Little Fox unzips his backpack at school and discovers he accidentally packed one snow boot and one flip-flop. Which feeling prediction fits that story clue best?",
      choices: [
        "Surprised or embarrassed about mismatched shoes",
        "Furious at his classroom chalkboard for being green",
        "Exhausted from running all around the school track",
      ],
      correct: 0,
    },
    show: {
      prompt:
        "Pause before the final page: Turtle worked carefully all week painting a bright welcome sign for the class garden, and every animal claps when they hang it on the gate. What will Turtle likely feel next, and what clue tells us?",
      choices: [
        "Worried, because the paintbrushes were stored inside a clay jar",
        "Proud, because everyone claps for the sign he painted",
        "Frustrated, because the garden gate is built out of brown wood",
      ],
      correct: 1,
      rubric: {
        what: "predicting how a story character will likely feel after an event before the page turn and pointing to the supporting story clue",
        notYet: "Names a feeling unrelated to the story event or turns the page without connecting the feeling to a clue.",
        partly: "Predicts a fitting feeling before the page turn and points to the supporting clue after one guiding question.",
        yes: "Independently predicts the character's likely feeling before the page turn and points to or names the story clue that supports it.",
      },
    },
  },

  "aivo.sel.1.spot-peer-wants": {
    materials: "peer-action photo cards (reaching, searching, waiting) and classroom props (crayons, puzzle piece, folding chair)",
    teach:
      "Sometimes a classmate does not ask out loud for help, yet their body and actions tell us what they need! Watching closely helps us notice and offer the kind of help that truly fits. If a friend stretches on tiptoes toward a high bin, they are reaching for something out of reach. If a friend peeks under tables and opens empty boxes, they are searching for something missing. If a friend stands quietly by a full bench holding their tray, they are waiting for space. We can check kindly and offer the exact help that fits!",
    guided: {
      prompt:
        "Near the game shelf, Kai notices Rosa stretching up on tiptoes toward a puzzle box, her fingertips just barely brushing the cardboard corner. What does Rosa's reaching action show she wants?",
      choices: [
        "Help bringing the puzzle box down from the high shelf",
        "Someone to turn off the classroom ceiling lights",
        "A brand-new stack of lined writing paper",
      ],
      correct: 0,
      hint: "Watch where Rosa's eyes and outstretched arm are aiming right now.",
    },
    practice: {
      prompt:
        "On the art rug, Noah is kneeling down, peeking under chairs and checking empty tubs with a puzzled face while holding a green marker cap in his hand. Which helping move fits Noah's searching action?",
      choices: [
        "Offer to help look around the rug for the missing green marker",
        "Hand Noah a pair of playground jump ropes",
        "Close the door so nobody else can enter the art corner",
      ],
      correct: 0,
    },
    sort: {
      prompt: "Match each classmate's action to the fitting help you can offer.",
      pairs: [
        ["Reaching across the table toward the paper-towel roll", "Pass the paper towels closer"],
        ["Standing beside a crowded reading bench holding a book", "Scoot over to make space"],
        ["Peeking inside coat pockets and scanning the floor", "Ask what is missing and help look"],
        ["Carrying a full paint tray up to a closed hallway door", "Pull the door open for them"],
      ],
    },
    check: {
      prompt:
        "Mei is standing quietly beside the craft table holding her paper and scissors while two classmates have spread their folders across the whole tabletop. What does Mei's waiting action show she needs?",
      choices: [
        "A second pair of scissors to hold in her other hand",
        "A little cleared tabletop space so she can sit down and work",
        "Someone to carry her finished paper out to her cubby",
      ],
      correct: 1,
    },
    reteach:
      "Let's practice our 'Watch, Guess, Offer' helper steps! First, watch what your classmate's hands and eyes are doing: are they reaching, searching, or waiting? Second, guess what would make their moment easier. Third, check kindly and offer that matching help—like sliding the glue closer, scooting over on the rug, or helping search under a table!",
    transfer: {
      setting: "at the public library",
      prompt:
        "At the community library children's table, Ezra notices a younger child peeking under the chairs while holding three wooden puzzle pieces and an empty board. What fitting help can Ezra offer?",
      choices: [
        "Take the wooden board away and put it on a high shelf",
        "Ask if a puzzle piece dropped and help look under the chairs",
        "Hand the younger child a stack of adult cookbooks",
      ],
      correct: 1,
    },
    show: {
      prompt:
        "Look at the picture of a classmate standing behind a busy sink with soapy hands, gazing up at the paper-towel handle that is too high to reach. Which move shows spotting what the peer needs and offering matching help?",
      choices: [
        "Turning the faucet water back on even faster",
        "Handing the classmate a dry coloring book from the desk",
        "Pulling down a clean paper towel and handing it to the classmate",
      ],
      correct: 2,
      rubric: {
        what: "spotting what a peer wants from actions like reaching, searching, or waiting and offering the matching help",
        notYet: "Does not notice the peer's action cues or offers an item unrelated to what the peer is reaching, searching, or waiting for.",
        partly: "Identifies what the peer wants after an adult points out the reaching, searching, or waiting cue, then offers matching help.",
        yes: "Independently spots what a peer wants from reaching, searching, or waiting actions and offers fitting help.",
      },
    },
  },

  // ─────────────────────────────── GRADE 2 ───────────────────────────────

  "aivo.sel.2.carry-group-role": {
    materials: "laminated group role lanyards (Leader, Timekeeper, Materials), a sand timer, and a board-game bin",
    teach:
      "When a small group plays a game or works on a team project, assigned roles keep everything running smoothly so every classmate belongs! Look at our three role cards: the Leader reads the steps and checks that every player gets a fair turn; the Timekeeper watches the visual clock and gives calm reminders when time is almost up; the Materials helper gathers supplies at the start and returns them at the end. Wearing or placing your role card on the table reminds you to carry your job all the way from start to finish.",
    guided: {
      prompt:
        "During a small-group trivia game, Maya wears the Materials role lanyard. The game cards need to be dealt at the start and packed into the bin at the end. Which job belongs to Maya?",
      choices: [
        "Deciding who goes first and reading trivia cards",
        "Passing out game cards and packing them back in the bin",
        "Watching the clock and giving a two-minute reminder",
      ],
      correct: 1,
      hint: "Look at the word on Maya's lanyard—Materials means taking care of the game pieces and supplies.",
    },
    practice: {
      prompt:
        "Leo is the Timekeeper for his three-person group building a paper bridge. The visual clock shows two minutes left before cleanup begins. What fits Leo's role best?",
      choices: [
        "Give a calm two-minute reminder before cleanup",
        "Hide the paper strips so his group stops early",
        "Trade lanyards with the Leader without asking",
      ],
      correct: 0,
    },
    sort: {
      prompt: "Match each group action to the assigned role card it belongs to.",
      pairs: [
        ["Read the game steps and invite the quietest teammate to go next", "Leader"],
        ["Watch the visual clock and give a calm two-minute reminder", "Timekeeper"],
        ["Bring the dice tray over and return it to the shelf at cleanup", "Materials"],
        ["Check that every player has taken an equal number of turns", "Leader"],
      ],
    },
    check: {
      prompt:
        "Halfway through a math card game, Priya (the Leader) pulls the supply basket away from Sam (the Materials helper) and tries to pack up early. What helps the group work together smoothly again?",
      choices: [
        "Stopping the math card game right away so nobody holds a role card",
        "Having every teammate tuck their role cards out of sight until recess",
        "Handing the basket back to Sam so each player keeps their role",
      ],
      correct: 2,
    },
    reteach:
      "Picture your group like a three-piece band where each musician plays a different instrument! Before acting, glance at your role card and ask, 'Is this part my job or my teammate's job?' When the Leader guides turns, the Timekeeper watches pacing calmly, and the Materials helper cares for the pieces from start to finish, the whole game feels fun and fair.",
    transfer: {
      setting: "at a neighborhood picnic",
      prompt:
        "At a community picnic ring-toss game, Mateo volunteers to be the Materials helper for the station. Which action shows Mateo carrying out his role through the whole game?",
      choices: [
        "Setting out the rings before play starts and wandering off before cleanup",
        "Handing out rings each round and packing every ring back in the tote",
        "Telling players who should throw first while leaving the rings scattered in the grass",
      ],
      correct: 1,
    },
    show: {
      prompt:
        "Nora is assigned the Timekeeper card during a fifteen-minute group poster challenge. Which choice shows Nora carrying out her role from start to finish?",
      choices: [
        "Watching the clock, sharing calm reminders, and signaling cleanup",
        "Putting her Timekeeper card in her pocket and spending the whole challenge sorting markers",
        "Warning her teammates every single minute that time is running low",
      ],
      correct: 0,
      rubric: {
        what: "carrying out an assigned group role (leader, timekeeper, materials) through an entire group activity using a role card",
        notYet: "Leaves the assigned role partway through the game or takes over other teammates' jobs without checking the role card.",
        partly: "Names what each role does and carries out their own role after one reminder to check the role card.",
        yes: "Names each role accurately and carries out their own assigned role consistently from the start of the activity to the end.",
      },
    },
  },

  "casel.g2.relationship.kind_words": {
    materials: "a three-step Peace Script card ('1. Say the problem, 2. Hear the other side, 3. Pick a fix together') and partner placemats",
    teach:
      "Even close friends run into small disputes—like both wanting the same scooter or seeing a game rule differently. Instead of grabbing, yelling, or storming away, we can walk through our three-step Peace Script using calm, kind words or symbol supports! Step 1: Say the problem clearly without blaming ('We both want the blue chalk right now'). Step 2: Hear the other side while keeping your body calm and listening closely. Step 3: Pick a fix together that feels fair to both people, like trading turns or splitting the chalk.",
    guided: {
      prompt:
        "During four-square, Eli and Zara disagree about whether the ball bounced inside the line, and Eli feels tempted to shout. Starting at Step 1 of the Peace Script, which kind, clear sentence begins the conversation?",
      choices: [
        "We saw the bounce differently and want to figure out if it was in or out",
        "You never play fair and you always ruin four-square for everyone",
        "I am taking the ball and leaving the playground right now",
      ],
      correct: 0,
      hint: "Step 1 states what happened clearly using calm words, with zero name-calling or walking away.",
    },
    practice: {
      prompt:
        "At the art table, Caleb just explained calmly why he wanted the wide paintbrush for his sky. Now his partner Hana starts sharing why she wanted it for her ocean. What is Caleb's job during Step 2 ('Hear the other side')?",
      choices: [
        "Repeat his own reason louder while Hana is still talking",
        "Walk away from the art table before Hana finishes her sentence",
        "Listen quietly without interrupting so he understands Hana's side",
      ],
      correct: 2,
    },
    sort: {
      prompt: "Match each peaceful conversation move to the right step of the three-step dispute script.",
      pairs: [
        ["Say 'We both want to sit on the green beanbag right now'", "Step 1: Say the problem"],
        ["Listen while your partner explains they waited since morning", "Step 2: Hear the other side"],
        ["Agree to share the five-minute sand timer on the beanbag", "Step 3: Pick a fix together"],
        ["Suggest flipping a coin to choose who sits first", "Step 3: Pick a fix together"],
      ],
    },
    check: {
      prompt:
        "Omar and Tessa already stated their problem about the science tablet and listened calmly to each other's side. Which step completes the Peace Script?",
      choices: [
        "Start arguing about who started the disagreement first",
        "Choose a fair fix together that both Omar and Tessa agree to try",
        "Ask a third classmate to pick a winner without listening",
      ],
      correct: 1,
    },
    reteach:
      "Imagine passing a smooth talking stone across the desk between you and your partner! First, hold the stone and name the small problem with calm, kind words—or tap it on your AAC board—without blaming. Next, pass the stone over and truly listen to the other side. Last, set the stone right in the middle while both of you pick one fair fix together.",
    transfer: {
      setting: "at a neighborhood park",
      prompt:
        "At the neighborhood park, Malik and another child arrive at the slide ladder at the exact same second. Using our Peace Script, what is Malik's calmest move?",
      choices: [
        "Say 'We both got here together,' listen, and agree who goes first",
        "Climb straight past the other child's elbows without saying a word",
        "Shout that he spotted the slide ladder first and block the steps",
      ],
      correct: 0,
    },
    show: {
      prompt:
        "Chloe and Ben both reach for the last magnifying glass at the science table. Which sequence shows them using kind words to complete all three steps of the Peace Script?",
      choices: [
        "Both pull on the handle until Ben drops it and stomps back to his desk",
        "Chloe yells 'I touched it first!' and Ben walks away without answering",
        "Chloe names the problem, hears Ben's side, and they agree to share",
      ],
      correct: 2,
      rubric: {
        what: "working through a small dispute using calm words or symbol supports across all three steps: say the problem, hear the other side, pick a fix together",
        notYet: "Grabs, raises their voice, blames the partner, or walks away instead of engaging in the taught script.",
        partly: "States the problem calmly or listens to the other side, and needs an adult prompt to reach a shared fix together.",
        yes: "Uses calm words or symbol supports independently to state the problem, hear the other side, and agree on a fair fix together.",
      },
    },
  },

  "aivo.sel.2.specific-compliment": {
    materials: "compliment sentence strips ('Thank you for ___' / 'I noticed how you ___') and two baskets labeled 'Names the action' and 'Too general'",
    teach:
      "Saying 'You are nice' feels friendly, yet naming the EXACT thing a classmate actually did makes a compliment or thank-you shine twice as bright! A specific compliment tells your friend the real action you noticed—like 'Thank you for holding the door when I carried the art bin' or 'I loved how you added tiny windows to the bus in your drawing.' Whether you speak it, write a note, or build it with a symbol strip, naming the real action shows your classmate you truly saw their effort.",
    guided: {
      prompt:
        "Sofia lent her spare eraser to Amir when his eraser crumbled during math. Which thank-you is specific because it names what Sofia actually did?",
      choices: [
        "You are one of the coolest friends here, Sofia",
        "You do such a nice job in math class, Sofia",
        "Thanks for lending me your spare eraser, Sofia",
      ],
      correct: 2,
      hint: "Look for the thank-you that tells the exact helpful action Sofia did for Amir.",
    },
    practice: {
      prompt:
        "During partner reading, Owen waited quietly while Lily sounded out a tricky word instead of blurting it out for her. Which compliment names Owen's real action?",
      choices: [
        "You are the nicest reading partner in second grade",
        "Thanks for waiting while I sounded out that word",
        "Partner reading time was super fun for us today",
      ],
      correct: 1,
    },
    sort: {
      prompt: "Sort each classmate compliment into whether it names a specific action or is too general.",
      pairs: [
        ["Thank you for helping me zip my stuck backpack!", "Names the action"],
        ["You are really awesome!", "Too general"],
        ["I noticed how you invited Kai into our block game!", "Names the action"],
        ["Great job today!", "Too general"],
      ],
    },
    check: {
      prompt:
        "Noah helped Rosa pick up spilled math counters without being asked. Why is 'Thank you for helping me gather the counters' a stronger compliment than 'You are great'?",
      choices: [
        "It names the exact helpful action Rosa appreciated",
        "It uses fewer words so Rosa finishes speaking",
        "It tells Noah to clean up counters every day",
      ],
      correct: 0,
    },
    reteach:
      "Let's try the 'Movie Clip Test' on any compliment! Close your eyes and ask, 'Can I picture a real movie clip of what my classmate did?' 'You are cool' shows no movie clip at all, while 'I loved how you shaded the ocean waves with two blues' plays the exact action right in your mind! Use 'Thank you for ___' or 'I noticed how you ___' to make every compliment real.",
    transfer: {
      setting: "after soccer practice",
      prompt:
        "During neighborhood soccer practice, Mei's teammate Ezra passed her an open shot near the goal and cheered loudly when she kicked. Which compliment after practice names Ezra's exact action?",
      choices: [
        "You are honestly the very best teammate ever, Ezra!",
        "That whole afternoon soccer practice was awesome!",
        "Thanks for passing me that shot and cheering!",
      ],
      correct: 2,
    },
    show: {
      prompt:
        "Ava wants to build a real compliment on her symbol strip for Ravi after Ravi taught her how to fold a paper boat step by step. Which sentence names Ravi's specific action?",
      choices: [
        "You are always so friendly and helpful to everybody in class",
        "Thank you for showing me how to fold that paper boat",
        "Folding paper crafts is my favorite thing to do on Fridays",
      ],
      correct: 1,
      rubric: {
        what: "giving a classmate a specific compliment or thank-you tied to an actual action and sorting specific compliments from too-general ones",
        notYet: "Offers only a general praise word like 'nice' or 'cool' without naming any real action the classmate did.",
        partly: "Sorts specific and general compliments accurately or adds a specific action after one prompt from a sentence strip.",
        yes: "Independently gives a compliment or thank-you naming a classmate's real action (by speech, writing, or symbol strip) and sorts examples accurately.",
      },
    },
  },

  "aivo.sel.2.accident-or-on-purpose": {
    materials: "scenario picture cards, two sorting mats ('Accident' and 'On purpose'), and response cards ('It is okay, let us fix it' / 'Say stop or get adult help')",
    teach:
      "When someone bumps into us or knocks something over, it is completely normal to feel startled or upset right away! Before we respond, we check the clues to see if it was an accident or done on purpose. In an accident, the person did not mean for it to happen—maybe they tripped, looked surprised, said 'Oops, sorry!', or reached down to help fix it. In an on-purpose act, the person chose to do it—maybe they aimed right at someone, ignored 'Stop,' or laughed when something broke. Checking the clues helps us choose a fair next step!",
    guided: {
      prompt:
        "In the coat hallway, Elena turns around to grab her jacket and her backpack accidentally bumps Theo's lunchbox off the bench. Elena gasps, says 'Oh no, I am sorry!', and kneels to pick it up. What do the clues tell us?",
      choices: [
        "Elena planned to knock Theo's lunchbox down before school started",
        "Elena was laughing because she wanted Theo's applesauce to spill",
        "It was an accident—Elena turned unaware and immediately helped",
      ],
      correct: 2,
      hint: "Look closely at Elena's surprised face, her apology, and her kneeling to pick up the lunchbox.",
    },
    practice: {
      prompt:
        "At the painting table, Maya already asked a classmate to stop flicking paint, yet the classmate grins, aims the brush right at Maya's paper, and flicks wet paint again. Which fair response fits an on-purpose act?",
      choices: [
        "Say 'Stop' firmly and ask the teacher for help",
        "Flick wet paint back onto the classmate's sweater",
        "Say 'It is totally fine' and let them paint over her whole drawing",
      ],
      correct: 0,
    },
    sort: {
      prompt: "Sort each school scenario into whether the clues point to an accident or an on-purpose act.",
      pairs: [
        ["Tripping on a rug edge and bumping a classmate's block wall", "Accident"],
        ["Kicking a tower down right after a friend says 'Please do not touch'", "On purpose"],
        ["Spilling paint water when your sleeve catches the plastic cup", "Accident"],
        ["Hiding a classmate's glove behind a shelf to make them upset", "On purpose"],
      ],
    },
    check: {
      prompt:
        "While reaching for scissors, Leo's elbow accidentally tips Priya's pencil box onto the floor, and Leo immediately says, 'Oops, sorry! Let me help pick these up.' What is a fair response from Priya?",
      choices: [
        "Push Leo's math workbook onto the floor so they are even",
        "Tell Leo 'It is okay, thanks for helping me pick them up'",
        "Tell the teacher that Leo broke her pencil box on purpose",
      ],
      correct: 1,
    },
    reteach:
      "Be a Clue Checker before picking your response! Ask two calm questions: First, did their body trip or slip, and did they look surprised or help fix it? Those clues signal an accident, where a fair response is 'It is okay, let us fix it together.' Second, did they aim, repeat it after hearing 'Stop,' or laugh while someone felt hurt? Those clues signal on purpose, where a fair response is saying 'Stop' firmly or bringing in a trusted adult.",
    transfer: {
      setting: "during gym relay",
      prompt:
        "Chasing a rolling bounce ball in gym, Sam slips on an untied lace and bumps Mateo's arm. Sam freezes, asks 'Are you okay?', and checks if Mateo is hurt. What is a fair response from Mateo?",
      choices: [
        "Shove Sam back so Sam remembers to tie his sneakers next time",
        "Refuse to play gym class with Sam for the rest of the month",
        "Say 'My arm is okay—I know it was an accident'",
      ],
      correct: 2,
    },
    show: {
      prompt:
        "Card A shows a child tripping on a tree root, stepping on a chalk star by mistake, and saying 'Sorry, let me help redraw it!' Card B shows a child staring straight at the star and stomping it out while laughing. Which choice matches both cards to fair responses?",
      choices: [
        "Card A: accident ('Let us fix it'); Card B: on purpose ('Say stop or get help')",
        "Both Card A and Card B are accidents that need no response from anyone at all",
        "Card A: on purpose ('Get adult help right away'); Card B: accident ('Let us redraw it')",
      ],
      correct: 0,
      rubric: {
        what: "using clues to sort scenarios into accidents versus on-purpose acts and selecting a fair response to each",
        notYet: "Treats accidents and on-purpose acts identically or selects a retaliatory response without using the clues shown.",
        partly: "Sorts scenarios into accident and on-purpose piles accurately, and picks fair responses with one adult prompt.",
        yes: "Independently uses scenario clues to tell accidents apart from on-purpose acts and selects a fair response for each.",
      },
    },
  },

  "aivo.sel.2.size-the-problem": {
    materials: "a three-level problem-size ladder (Small, Medium, Big), everyday problem picture cards, and 'I can handle it' / 'Get adult help' badges",
    teach:
      "Problems come in different sizes, and sizing a problem helps us know whether we can try a kid-sized fix ourselves or whether we need a grown-up right away! Small problems—like a snapped crayon, losing a turn in a board game, or misplacing a glue stick—can be handled calmly on our own or with a partner. Big problems—like someone getting hurt, broken glass on the tile, someone feeling unsafe, or someone refusing to stop hurting feelings—ALWAYS belong to an adult helper right away!",
    guided: {
      prompt:
        "Right before spelling time, Nora's pencil point snaps cleanly off. Where does this sit on the problem-size ladder, and who can handle it?",
      choices: [
        "Small—Nora can sharpen it or grab a spare pencil",
        "Big emergency—call the school office right away",
        "Big problem—stop spelling class until tomorrow",
      ],
      correct: 0,
      hint: "Ask yourself: is anyone hurt or unsafe, or is there an easy classroom fix Nora can do herself?",
    },
    practice: {
      prompt:
        "During recess, Eli slips off the low climbing bars, scrapes both palms, and sits crying because his wrist hurts when he moves it. What size problem is this and what is the right move?",
      choices: [
        "Small problem—tell Eli to brush off his hands and keep climbing",
        "Big problem—get a playground grown-up right away for care",
        "Small problem—wait until dismissal to tell his teacher",
      ],
      correct: 1,
    },
    sort: {
      prompt: "Sort each everyday problem into whether you can handle it yourself or need adult help.",
      pairs: [
        ["Your crayon snaps in half while coloring a map", "I can handle it"],
        ["A glass jar drops and shatters beside the science sink", "Get adult help"],
        ["You and a partner both want to roll the dice first", "I can handle it"],
        ["Someone keeps shoving a classmate on the stairs after 'Stop'", "Get adult help"],
      ],
    },
    check: {
      prompt:
        "Zara accidentally spills a small scoop of dry rice beside the sensory bin. After checking the problem-size ladder, she realizes it is a small problem. What kid-sized fix can Zara handle herself?",
      choices: [
        "Leave the dry rice on the floor and move tables",
        "Walk to the nurse's office about the spilled rice",
        "Sweep the rice up with the small broom and dustpan",
      ],
      correct: 2,
    },
    reteach:
      "Run our quick Safety Check whenever a problem pops up! Ask: 'Is anyone hurt, sick, lost, or unsafe—or is something dangerous like broken glass on the floor?' If YES, that is a Big problem and getting a grown-up is ALWAYS the smart, brave move. If NO, it is a Small problem you can solve calmly with a tool, a trade, or a partner fix!",
    transfer: {
      setting: "at a cousin's house",
      prompt:
        "While helping set the table at his cousin's house, Caleb bumps a ceramic mug and sharp broken pieces scatter across the kitchen floor. What is the safe choice?",
      choices: [
        "Step back and get a grown-up to sweep the sharp pieces",
        "Pick up the sharp ceramic pieces with his bare hands",
        "Kick the sharp pieces under the fridge out of sight",
      ],
      correct: 0,
    },
    show: {
      prompt:
        "Before recess, Hana spots two problems: her sneaker lace came untied, AND a classmate got stung on the cheek by a bee near the bench. Which answer sizes both problems accurately?",
      choices: [
        "Both problems are small enough to wait quietly until recess finishes",
        "Untied lace: small (handle it); bee sting: big (get adult help)",
        "The untied lace needs the school nurse; the bee sting only needs a paper towel",
      ],
      correct: 1,
      rubric: {
        what: "sorting everyday problems on a problem-size scale into ones they can handle alone and ones that need adult help, and naming a fix for small ones",
        notYet: "Does not distinguish small kid-sized problems from big safety problems that require adult help.",
        partly: "Sorts most problem pictures accurately on the scale and names a fix for a small problem after one cue.",
        yes: "Independently places problems on the problem-size scale, identifies 'I can handle it' versus 'adult help,' and names a fitting fix for small problems.",
      },
    },
  },

  "casel.g2.decision.stop_think": {
    materials: "a traffic-light 'Stop -> Think -> Choose' visual card and small-problem scenario cards",
    teach:
      "When a small problem pops up, our very first urge is not always our safest or fairest plan. Our traffic-light Stop-Think-Choose card gives our brain a smart three-step pause! Red means STOP: pause your hands and body before reacting. Yellow means THINK: imagine two choices and ask, 'What could happen next for each one? Is it safe and fair?' Green means CHOOSE: pick the safe, fair option and put it into action!",
    guided: {
      prompt:
        "At the library bin, Omar spots the last shark book just as his classmate Tessa reaches it half a second first. Omar pauses at the red STOP circle on his visual card. What does Omar do next at the yellow THINK circle?",
      choices: [
        "Tug the shark book away quickly before Tessa opens the cover",
        "Think what happens if he grabs versus asking to read next",
        "Leave the library right away without checking out any book",
      ],
      correct: 1,
      hint: "At the yellow THINK step, you play a quick movie in your head of what happens next for each option.",
    },
    practice: {
      prompt:
        "At recess kickball, Malik really wants to pitch, even though the rotation chart shows it is Chloe's turn. Before grabbing the ball, Malik runs Stop-Think-Choose. Which choice is both safe and fair?",
      choices: [
        "Roll the kickball into the bushes so nobody gets to pitch",
        "Stand on the pitcher's spot and refuse to move for Chloe",
        "Let Chloe take her turn and check when his turn comes next",
      ],
      correct: 2,
    },
    sort: {
      prompt: "Match each decision-making action to its step on the Stop-Think-Choose card.",
      pairs: [
        ["Pause your body and take a calm breath before acting", "Stop"],
        ["Ask 'What will happen next if I try option A versus option B?'", "Think"],
        ["Check whether an option keeps people safe and treats them fairly", "Think"],
        ["Carry out the safe, fair option you selected", "Choose"],
      ],
    },
    check: {
      prompt:
        "Ben accidentally smudges Sofia's wet watercolor sky and feels worried she will be upset. Before sneaking away, Ben pauses to THINK. What is likely to happen next if he sneaks away instead of telling Sofia and offering to help?",
      choices: [
        "Sofia may feel hurt finding it alone instead of fixing it together",
        "The wet smudge will magically vanish before Sofia returns to the easel",
        "Sofia will be happier never knowing what happened to her painting",
      ],
      correct: 0,
    },
    reteach:
      "Touch the three glowing lights on our visual card in order: Red says STOP—freeze your hands and words for a calm breath. Yellow says THINK—imagine the next moment for two possible choices and test if each one is safe and fair. Green says CHOOSE—go ahead with your best, kindest option. Even a tiny pause helps you make choices you feel proud of!",
    transfer: {
      setting: "in the school cafeteria",
      prompt:
        "In the lunch line, Amir notices he accidentally picked up two juice boxes while the classmate behind him sees the tray is now empty. After running Stop and Think, which choice is fair?",
      choices: [
        "Hide the second juice box inside his coat pocket quickly",
        "Give the extra juice box back so his friend gets one",
        "Drink both juice boxes before walking to his lunch table",
      ],
      correct: 1,
    },
    show: {
      prompt:
        "Owen spots a shiny dinosaur sticker lying on the floor right beside Lily's open pencil pouch. Which story shows Owen running all three steps of Stop-Think-Choose?",
      choices: [
        "Sticking the dinosaur straight onto his own notebook without pausing",
        "Kicking the sticker under a shelf so nobody argues over who saw it",
        "Pausing, thinking how Lily would feel, and asking if it is hers",
      ],
      correct: 2,
      rubric: {
        what: "running the Stop-Think-Choose routine from a visual card when a small problem comes up and weighing outcomes before choosing",
        notYet: "Acts immediately on first impulse without pausing to consider what might happen next.",
        partly: "Pauses at the Stop step after an adult points to the visual card and weighs one option before choosing.",
        yes: "Independently pauses using the Stop-Think-Choose card, considers likely outcomes of options, and chooses a safe, fair action.",
      },
    },
  },

  "aivo.sel.2.feeling-when-frame": {
    materials: "sentence-frame strips ('I felt ___ when ___'), feeling word cards, and school-moment picture cards",
    teach:
      "Naming a feeling is a great start, and connecting it to the moment that brought it helps classmates and grown-ups truly understand us! Look at our sentence frame: 'I felt ___ when ___.' The first blank holds a feeling word—and remember, every honest feeling is welcome and never graded as wrong. The second blank names the real event or moment that brought that feeling, like 'I felt proud when I finished my chapter book' or 'I felt disappointed when rain moved recess indoors.' You can speak it, write it, or build it with AAC symbols!",
    guided: {
      prompt:
        "Kai worked steadily with his table team to stack every science tray neatly, and the teacher thanked them for their teamwork. Which sentence completes both blanks of the frame clearly?",
      choices: [
        "I felt proud when we stacked our science trays",
        "I felt science trays when our proud table finished up",
        "I felt blue crayons when Tuesday morning class began",
      ],
      correct: 0,
      hint: "Check that the first blank holds a feeling word and the second blank tells the real event that brought it.",
    },
    practice: {
      prompt:
        "Rosa looked forward to easel painting all week, and when she arrived at art center, every easel was already full. Which completed frame connects Rosa's feeling to what happened?",
      choices: [
        "I felt wooden easels when art center started this afternoon",
        "I felt paintbrushes when the yellow paint jar ran empty",
        "I felt frustrated when every easel was already full",
      ],
      correct: 2,
    },
    sort: {
      prompt: "Match each 'I felt ___ when' starter to the school moment that clearly connects with it.",
      pairs: [
        ["I felt excited when", "our class climbed aboard the field-trip bus"],
        ["I felt nervous when", "it was my turn to read aloud for visitors"],
        ["I felt relieved when", "I found my missing library book inside my cubby"],
        ["I felt grateful when", "my table partner lent me an extra pencil"],
      ],
    },
    check: {
      prompt:
        "During check-in, Noah wrote, 'I felt happy when blue.' What part of the 'I felt ___ when ___' frame does Noah still need to finish?",
      choices: [
        "He needs to pick a brighter color word instead of blue",
        "He needs to replace 'blue' with the event that brought his feeling",
        "He needs to erase the word 'happy' because happy cannot go in the frame",
      ],
      correct: 1,
    },
    reteach:
      "Check both puzzle pieces on your sentence strip! Piece one ('I felt ___') always holds a feeling word—such as proud, calm, worried, excited, or frustrated. Piece two ('when ___') always tells the event or moment that happened—never just a random object. Snapping both pieces together turns a feeling into a clear story your friends and family can understand.",
    transfer: {
      setting: "talking after school",
      prompt:
        "Over an afternoon snack at home, Mei wants to tell her grandma about the great moment she jumped rope three times in a row at recess. Which sentence completes our frame cleanly?",
      choices: [
        "I felt jump ropes when recess bell rang on the yard",
        "I felt playground blacktop when my friends smiled wide",
        "I felt proud when I jumped rope three times at recess",
      ],
      correct: 2,
    },
    show: {
      prompt:
        "Ezra builds an AAC sentence strip to share how he felt when his class cheered for his puppet show. Which strip completes BOTH parts of the 'I felt ___ when ___' frame?",
      choices: [
        "I felt glad when my class clapped for my show",
        "I felt puppet show when everybody clapped their hands",
        "I felt noisy stage when the classroom curtains opened",
      ],
      correct: 0,
      rubric: {
        what: "completing the frame 'I felt ___ when ___' by speech, writing, or AAC to connect a feeling word to the event that brought it",
        notYet: "Fills in only one blank or pairs a feeling word with an unrelated word instead of an event.",
        partly: "Completes both blanks of 'I felt ___ when ___' after an adult offers a visual event reminder.",
        yes: "Independently completes 'I felt ___ when ___' via speech, writing, or AAC with a clear feeling word and matching event.",
      },
    },
  },

  "aivo.sel.2.rate-feeling-size": {
    materials: "a three-zone feelings thermometer (Small, Medium, Big) with a sliding clip and story scenario cards",
    teach:
      "Feelings do not only have names—they also have sizes, just like rain shifting from a light sprinkle to a pouring thunderstorm! On our feelings thermometer, Small sits near the bottom (a mild feeling that passes easily), Medium sits in the middle (strong enough to distract you a little), and Big sits near the top (so strong your whole body feels it). Remember, two people can rate the same event at different spots on their thermometers, and every honest rating is welcome at check-in!",
    guided: {
      prompt:
        "Ava's crayon dulls slightly, so she mildly sighs and picks another shade. Meanwhile, Ravi's whole clay castle collapses right before family night, and hot tears spill as his hands shake. Which character's clues show a BIG frustration on the thermometer?",
      choices: [
        "Ava, because she quietly traded one worn crayon color for another",
        "Neither character, because clay and crayons never cause frustration",
        "Ravi, because his castle collapsed and his hands shake with tears",
      ],
      correct: 2,
      hint: "Compare how strongly each character's body and moment reacted—tiny blip or whole-body wave?",
    },
    practice: {
      prompt:
        "While reading quietly, Elena hears a brief unexpected beep from the hallway speaker, glances up for one second, and turns calmly back to her book. Which zone on a surprise thermometer fits Elena's clues?",
      choices: [
        "Big—a huge overwhelming shock that stopped her reading",
        "Small—a brief blip of surprise that passed right away",
        "Medium—a lasting worry that stayed with her all afternoon",
      ],
      correct: 1,
    },
    sort: {
      prompt: "Match each described character clue to the zone it fits on the feelings thermometer.",
      pairs: [
        ["A quick two-second frown when a marker squeaks on paper", "Small feeling"],
        ["Tapping your foot and feeling stuck after three tries on a math puzzle", "Medium feeling"],
        ["Heart pounding hard, hot tears, and wanting to hide after losing a treasured toy", "Big feeling"],
        ["A soft, easy smile while listening to quiet afternoon music", "Small feeling"],
      ],
    },
    check: {
      prompt:
        "Theo asks how a small worry is different from a big worry on the feelings thermometer. Which comparison clearly describes a difference between the two sizes?",
      choices: [
        "Small worry passes quickly; big worry fills your body and blocks focus",
        "Small worry happens in the morning; big worry happens at bedtime",
        "Small worry is allowed at school; big worry cannot be shared",
      ],
      correct: 0,
    },
    reteach:
      "Slide the clip up and down our thermometer together with one familiar feeling—excitement! At the bottom (Small), you give a gentle smile hearing apples are for snack. In the middle (Medium), you bounce eagerly in your chair before art class. At the top (Big), you jump up and cheer when a favorite cousin walks through the door! Rating the size honestly helps us understand what support fits best.",
    transfer: {
      setting: "at a home check-in",
      prompt:
        "Before her first swim lesson, Maya notices her tummy feels fluttery and she asks her dad three times how deep the pool is, yet she still calmly packs her towel and goggles. Which thermometer zone best describes Maya's worry clues?",
      choices: [
        "Medium worry—fluttery tummy, yet she still packs up",
        "No feeling—her body shows zero clues of worry",
        "Big panic—she cannot stay near her bag or dad",
      ],
      correct: 0,
    },
    show: {
      prompt:
        "Leo feels a tiny bit disappointed when his pencil rolls off his desk (he picks it up smiling), while Sam feels deeply disappointed when his team's picnic gets rained out and he cries on the bench. Which statement accurately describes their feeling sizes?",
      choices: [
        "Both Leo and Sam are feeling the exact same small disappointment",
        "Leo shows small disappointment; Sam shows big disappointment",
        "Sam's feeling is small because rain happens outdoors, while Leo's is big",
      ],
      correct: 1,
      rubric: {
        what: "rating feeling intensity as small, medium, or big on a feelings thermometer and naming a difference between small and big versions of a feeling",
        notYet: "Points to the thermometer without connecting the level to feeling strength or comparing small and big versions.",
        partly: "Marks small, medium, or big on the thermometer for check-in or one scenario, and describes a size difference after a cue.",
        yes: "Independently rates feeling sizes on a thermometer for check-ins and scenarios and names a clear difference between a small and big version.",
      },
    },
  },

  "aivo.sel.2.strengths-chart": {
    materials: "a two-column 'Two Strengths / One Still Learning' chart, skill picture cards, and star stickers",
    teach:
      "Every single person in our school—kids and grown-ups alike—has things they already do well AND things they are still practicing! Our Strengths Chart has two spaces for strengths you already shine at, and one space labeled 'Still Learning' for a skill you are growing next. Putting a skill under 'Still Learning' is never embarrassing; it simply means 'not yet—I am building it!' Sharing one real example for a strength shows how you already use it every day.",
    guided: {
      prompt:
        "Priya already organizes classroom books neatly and cheers kindly for friends at recess, and right now she is practicing tying double-knot shoelaces. Which item belongs in Priya's 'Still Learning' box?",
      choices: [
        "Organizing classroom picture books neatly on the shelf",
        "Tying double-knot shoelaces",
        "Cheering kindly for friends during recess games",
      ],
      correct: 1,
      hint: "Look for the one skill Priya is currently practicing rather than the two she already does well.",
    },
    practice: {
      prompt:
        "Sam wants his Strengths Chart to include every required part: two things he does well and one thing he is still learning. Which chart is filled out completely?",
      choices: [
        "Strengths: maps, sharing turns; Still learning: asking for help",
        "Strengths: drawing neighborhood maps; Still learning: left completely blank",
        "Strengths: left completely blank; Still learning: tying shoes and spelling",
      ],
      correct: 0,
    },
    sort: {
      prompt: "Sort each statement from Mateo's chart into 'Strength I already use' or 'Still learning next.'",
      pairs: [
        ["I build sturdy block bridges that hold toy cars", "Strength I already use"],
        ["I notice when a classmate sits alone and invite them over", "Strength I already use"],
        ["I am practicing keeping my desk tidy after math center", "Still learning next"],
        ["I am working on taking three slow breaths when frustrated", "Still learning next"],
      ],
    },
    check: {
      prompt:
        "Nora listed 'Caring listener' as one of her two strengths on her chart. Which concrete example best supports Nora's listed strength?",
      choices: [
        "She sprinted across the grass before recess ended",
        "She stacked twelve paper cups during indoor recess",
        "She remembered the details of her partner's weekend story",
      ],
      correct: 2,
    },
    reteach:
      "Picture your Strengths Chart like a sunny window garden! Two bright flowers are already blooming (the two strengths you already do well), and one green sprout is growing taller each week (the one skill you are still learning). Every learner's chart looks unique, and adding a real example beside one blooming strength helps you celebrate how far you have already come!",
    transfer: {
      setting: "at a family conference",
      prompt:
        "During family night, Eli shows his dad his chart with two strengths ('careful painter' and 'helpful line partner') and one still-learning skill ('waiting my turn before calling out'). Why is Eli's chart helpful?",
      choices: [
        "It hides what Eli practices so his dad sees only easy skills",
        "It celebrates what Eli does well and names his next growing skill",
        "It proves Eli has no new skills left to learn in second grade",
      ],
      correct: 1,
    },
    show: {
      prompt:
        "Zara already placed two strengths on her chart ('remembering story details' and 'helping classmates open tight glue lids') and shared an example for one. What does Zara need to add to complete her chart?",
      choices: [
        "Two more copies of the exact same strength card",
        "A list of classmates' strengths instead of her own",
        "One skill she is still learning next",
      ],
      correct: 2,
      rubric: {
        what: "completing a strengths chart with two strengths, one still-learning item, and a concrete example of one listed strength",
        notYet: "Leaves either the strengths section or the still-learning section blank and does not connect any strength to an example.",
        partly: "Fills in two strengths and one still-learning item, and shares a matching example after one adult prompt.",
        yes: "Independently fills the chart with two strengths and one still-learning item (by writing, drawing, or cards) and gives a fitting example.",
      },
    },
  },

  "aivo.sel.2.match-strategy-to-size": {
    materials: "a feelings thermometer paired with a Strategy Match board (small-feeling tools, medium-feeling tools, big-feeling tools)",
    teach:
      "Just like a tiny drizzle only needs a jacket hood while a heavy downpour needs rain boots and an umbrella, we match the size of our calming strategy to the size of our feeling! For a small feeling, a quick right-in-place tool—like taking two slow belly breaths or dropping your shoulders—settles your body while you stay in the activity. For a medium feeling, a brief reset like sipping water or counting to ten helps. For a big feeling, a bigger strategy—like showing your break card and stepping away to the calm corner—gives your body real room to reset.",
    guided: {
      prompt:
        "Caleb rates his annoyance as SMALL on the thermometer after his eraser leaves a tiny smudge on his spelling sheet. Which calming strategy best matches the size of his feeling?",
      choices: [
        "Leave class right away for a long hallway walk",
        "Climb into the calm-corner beanbag until lunch",
        "Take two slow breaths in his seat and keep writing",
      ],
      correct: 2,
      hint: "For a small feeling at the bottom of the thermometer, look for a quick strategy Caleb can use right in place.",
    },
    practice: {
      prompt:
        "Hana's heart is racing fast, hot tears are spilling, and the noisy group table feels completely overwhelming—she rates her feeling as BIG. Which calming strategy best fits a big feeling?",
      choices: [
        "Ignore her body and sit frozen at the loud table",
        "Show her break card and take a calm-corner break away",
        "Blink once and pretend the room feels quiet",
      ],
      correct: 1,
    },
    sort: {
      prompt: "Match each calming strategy card to the level on the feelings thermometer that it fits best.",
      pairs: [
        ["Take two slow belly breaths right in your chair", "Small feeling"],
        ["Roll your shoulders down gently while staying with the lesson", "Small feeling"],
        ["Pause for a quick cool sip of water and a stretch", "Medium feeling"],
        ["Show your break card and rest away from the noise in the calm corner", "Big feeling"],
      ],
    },
    check: {
      prompt:
        "Omar felt a small flutter of nervousness before starting a familiar math sheet and immediately asked to leave class for a long break in the hallway. Why might an in-place strategy fit better first?",
      choices: [
        "Hallway breaks are never allowed for any student in second grade",
        "Small feelings are not real enough to use any strategy at all",
        "A quick breath fits a small feeling and keeps Omar in class",
      ],
      correct: 2,
    },
    reteach:
      "Hold the feelings thermometer right beside our Strategy Match board! At the bottom (Small), pick stay-in-place tools like two quiet breaths or squeezing your hands softly in your lap. In the middle (Medium), pick brief resets like counting slowly to ten or getting a sip of water. At the top (Big), pick break-away tools like the calm corner or walking with a trusted adult. Matching tool size to feeling size keeps you comfortable and supported.",
    transfer: {
      setting: "at a loud birthday party",
      prompt:
        "At a crowded indoor birthday party with booming speakers, Tessa rates her overwhelmed feeling as BIG on her mental thermometer. Which matching strategy can Tessa ask her parent for?",
      choices: [
        "Step into a quiet hall or patio for a sensory break",
        "Move right next to the speaker to get used to it",
        "Stay silent in the loudest spot squeezing her eyes",
      ],
      correct: 0,
    },
    show: {
      prompt:
        "Malik checks his thermometer and rates his frustration as SMALL after misspelling one word on his science label. Which strategy card matches Malik's small feeling?",
      choices: [
        "Take two calm breaths in place, erase, and rewrite it",
        "Pack up his whole science project and leave the classroom",
        "Sit in the calm corner for twenty minutes away from his table",
      ],
      correct: 0,
      rubric: {
        what: "matching the size of a calming strategy (in-place tool for small feelings versus break away for big feelings) to a rated feeling size",
        notYet: "Picks calming strategies without linking them to whether the rated feeling is small, medium, or big.",
        partly: "Matches a strategy to a rated feeling size accurately and explains why after one adult cue.",
        yes: "Independently matches small and big strategies to thermometer levels and tells or shows why each strategy fits.",
      },
    },
  },

  "aivo.sel.2.return-after-break": {
    materials: "a laminated Break Plan card (Break Choice / 2-Minute Timer / Work I Return To) and a quiet-corner cushion",
    teach:
      "Taking a short, planned two-minute break helps our brains cool down and recharge—and coming back to our task finishes the job! Before leaving your seat, share or point to your three-part Break Plan: What kind of break am I taking (cushion sit or wall pushes)? How long is it (two minutes on the visual sand timer)? And what work am I coming back to (my math sheet or story draft)? Knowing all three parts before you go makes returning smoothly with at most one gentle reminder feel natural and easy.",
    guided: {
      prompt:
        "Chloe wants to take a planned short break during writing workshop. Which Break Plan clearly shows all three parts—what break, how long, and what comes next—before she leaves her desk?",
      choices: [
        "Walk around the classroom freely until afternoon recess starts",
        "Cushion sit, two-minute timer, then back to my story draft",
        "Take a break whenever I feel like it and decide later what to do",
      ],
      correct: 1,
      hint: "Check that Chloe's plan names the break activity, the two-minute length, and the exact task she will return to.",
    },
    practice: {
      prompt:
        "Ben took a planned two-minute stretch break in the calm corner during his reading job, and the very last grain of sand just dropped in the timer. What is Ben's next step?",
      choices: [
        "Return calmly to his seat and continue his reading job",
        "Flip the sand timer over three more times in a row",
        "Grab a recess board game instead of his reading job",
      ],
      correct: 0,
    },
    sort: {
      prompt: "Match each part of a planned Break Plan to the question it answers.",
      pairs: [
        ["Sitting on the cozy beanbag with soft headphones", "What kind of break"],
        ["Two minutes shown on the visual sand timer", "How long the break lasts"],
        ["Finishing the last three questions on my science sheet", "What task comes after"],
        ["Walking back to my desk when the timer finishes", "Returning after the break"],
      ],
    },
    check: {
      prompt:
        "Sofia's two-minute break timer ran out, and her teacher gave one gentle tap on the visual timer. Sofia keeps flipping through a comic book in the calm corner. What helps Sofia honor her Break Plan?",
      choices: [
        "Close the comic and walk back to the task she paused",
        "Wait for five more reminders before standing up",
        "Hide the sand timer behind the pillow out of view",
      ],
      correct: 0,
    },
    reteach:
      "Think of a planned two-minute break like a gentle boomerang: out for a quick reset, and right back home to your spot! Before leaving, leave your pencil resting right on the line where you stopped, and tap your three boxes: Break choice, Two minutes, Back to my job. Leaving a bookmark at your desk makes stepping right back into work calm and effortless.",
    transfer: {
      setting: "practicing piano at home",
      prompt:
        "While practicing a tricky piano line at home, Amir sets a two-minute water-and-stretch break plan with his mom. When the two-minute kitchen clock chimes softly, what completes Amir's plan?",
      choices: [
        "Head outside to shoot hoops without finishing his song",
        "Ask his mom to set four more two-minute timers in a row",
        "Return to the piano bench and try that line again",
      ],
      correct: 2,
    },
    show: {
      prompt:
        "Owen pauses his math puzzle for a planned two-minute break in the calm corner. Which scene shows Owen carrying out the full break-and-return routine?",
      choices: [
        "Leaving his desk silently without a plan and staying in the calm corner until lunch",
        "Sharing his two-minute plan, resting, and returning to the same puzzle",
        "Returning to his desk after the break and switching to free drawing instead of his math puzzle",
      ],
      correct: 1,
      rubric: {
        what: "showing a three-part break plan before leaving and returning to the same task after a planned two-minute break with at most one reminder",
        notYet: "Leaves without a break plan or needs multiple reminders and adult escort to return to the paused task.",
        partly: "Shares the break plan before leaving, or returns to a different activity and needs redirection back to the original task.",
        yes: "Shows or states the break plan (kind, length, next task) beforehand and returns to the same task after two minutes with at most one reminder.",
      },
    },
  },

  "aivo.sel.2.week-goal-steps": {
    materials: "a Weekly Goal Staircase chart with three step boxes, checkbox stickers, and weekly goal idea cards",
    teach:
      "Some goals are bigger than one afternoon—like reading a short chapter book, learning six new spelling words, or creating a habitat diorama by Friday! Splitting a weekly goal into two or three clear steps on a chart turns a big climb into an easy staircase. On Monday we place our weekly goal at the top, fill in Steps 1, 2, and 3 underneath, and tick off each finished box as we complete it across the week!",
    guided: {
      prompt:
        "Lily sets a weekly goal to build a clean milk-carton birdhouse by Friday. Which three-step chart splits Lily's goal in a smart, workable order?",
      choices: [
        "Step 1: cut carton; Step 2: paint and dry; Step 3: tie string",
        "Step 1: tie the hanger string; Step 2: hang an empty box; Step 3: look for a carton Friday",
        "Step 1: think about birds Monday; Step 2: hope it builds itself; Step 3: finish everything in five minutes",
      ],
      correct: 0,
      hint: "Check which staircase puts the steps in the real order Lily would make a birdhouse across the week.",
    },
    practice: {
      prompt:
        "Kai's weekly chart says 'Practice six spelling words by Friday' with three steps: Step 1 practice two words Monday, Step 2 practice two words Wednesday, Step 3 review all six Thursday. It is Wednesday afternoon and Kai just finished practicing his second pair. What should Kai do on his chart?",
      choices: [
        "Tick off all three boxes even though Thursday has not arrived yet",
        "Erase Step 1 so the chart looks brand-new again",
        "Tick off Step 2 and leave Step 3 ready for Thursday",
      ],
      correct: 2,
    },
    sort: {
      prompt: "Match each one-week goal to a helpful first step to put in Box 1 of the chart.",
      pairs: [
        ["Read a three-chapter early reader by Friday", "Read Chapter 1 on Monday"],
        ["Make a labeled butterfly life-cycle poster", "Sketch the four stages in pencil first"],
        ["Keep my cubby organized all week", "Sort loose papers into my folder Monday"],
        ["Learn a new jump-rope rhyme by Friday", "Practice the first two lines with a partner"],
      ],
    },
    check: {
      prompt:
        "Rosa wants to finish a book poster by Friday, so she writes just one huge line on her chart: 'Do the whole poster Friday morning.' Why is splitting the goal into two or three steps across the week more helpful?",
      choices: [
        "It adds extra hard homework to every single evening all week",
        "Small steps make it calmer and show progress across the week",
        "Wait-until-Friday plans always turn out neater without checking steps",
      ],
      correct: 1,
    },
    reteach:
      "Climb our 'First, Next, Last' goal staircase! Put your Friday goal at the top banner, then ask three gentle questions: 'What small piece can I finish early in the week? What comes in the middle? What finishes it up?' Ticking off each little box as you go lets you see your steady progress with pride!",
    transfer: {
      setting: "planning a home chore",
      prompt:
        "Noah sets a week goal at home to organize his crowded bookshelf by Saturday morning. Which three-step chart helps Noah finish smoothly across the week?",
      choices: [
        "Monday: shove every book under the bed; Tuesday: close the door; Saturday: forget the shelf",
        "Tuesday: clear papers; Thursday: group books; Friday: line shelf",
        "Saturday morning: ask his sister to clean the entire bookshelf for him",
      ],
      correct: 1,
    },
    show: {
      prompt:
        "Mei set a weekly goal to make a thank-you booklet for the school librarian by Friday, splitting it into writing notes, drawing pictures, and stapling the cover. Which choice shows Mei using her weekly goal chart completely?",
      choices: [
        "Leaving the chart blank inside her desk until after Friday passes",
        "Checking off all three steps on Monday morning before writing a single word",
        "Finishing each step across the week and ticking off every box",
      ],
      correct: 2,
      rubric: {
        what: "setting a one-week goal, splitting it into two or three steps on a chart, and ticking off each finished step across the week",
        notYet: "Names a large goal without breaking it into steps or does not track progress on the chart across the week.",
        partly: "Splits a weekly goal into steps with an adult prompt, or ticks off some finished steps when reminded.",
        yes: "Independently sets a one-week goal, breaks it into two or three clear steps on a chart, and ticks off each completed step.",
      },
    },
  },

  "aivo.sel.2.match-helpers-problems": {
    materials: "four school-helper photo cards (School Nurse, School Counselor, Classroom Teacher, Office Staff) and school problem scenario cards",
    teach:
      "Our school is full of caring grown-ups, and each helper has a special job! Knowing who helps with what means you get the right kind of support smoothly. Your Classroom Teacher helps with learning directions, class routines, and partner fixes. The School Nurse helps with scraped knees, tummy aches, bandages, and health needs. The School Counselor helps with big worries, friendship troubles, and talking through tough feelings. The Office Staff help with calling families, late sign-ins, lost-and-found messages, and bus or pickup plans.",
    guided: {
      prompt:
        "At recess, Ezra trips on the grass, scrapes his knee, and needs a clean wash and a bandage. Which school adult's special job is to care for Ezra's scraped knee?",
      choices: [
        "The office staff at the front phone desk",
        "The school nurse",
        "The library book helper",
      ],
      correct: 1,
      hint: "Think about which school helper has the bandages, ice packs, and health supplies.",
    },
    practice: {
      prompt:
        "Right before dismissal, Ava realizes she is not sure whether she is riding the bus home or getting picked up by her uncle today. Which school helper handles family phone calls and pickup changes?",
      choices: [
        "The school nurse",
        "The school counselor",
        "The office staff",
      ],
      correct: 2,
    },
    sort: {
      prompt: "Match each school problem to the caring school adult whose job is to help with it.",
      pairs: [
        ["A headache, fever, or scraped elbow", "School nurse"],
        ["Big worried feelings about a change at home or friendship trouble", "School counselor"],
        ["Feeling stuck on a math direction during class work", "Classroom teacher"],
        ["Calling a family member about a pickup change or late arrival note", "Office staff"],
      ],
    },
    check: {
      prompt:
        "Ravi has been feeling lonely and worried about a friendship trouble all week and wants a quiet grown-up who helps kids talk through tough feelings. Who is the best helper for Ravi to visit with a teacher pass?",
      choices: [
        "The school counselor",
        "The cafeteria cashier",
        "The playground crossing guard",
      ],
      correct: 0,
    },
    reteach:
      "Match each school helper to the main tool in their space! Classroom whiteboard = Teacher (learning and daily class fixes). Bandage kit = Nurse (body owies and feeling sick). Cozy talking chairs = Counselor (big feelings and friendship talks). Front-desk phone = Office Staff (family messages, sign-ins, and dismissal plans). And remember: if you ever feel unsure who to visit first, you can ALWAYS ask your teacher to guide you!",
    transfer: {
      setting: "arriving after an appointment",
      prompt:
        "After a morning dentist checkup, Elena arrives at school ten minutes late holding an excuse note from her mom. Which school helper does Elena check in with first?",
      choices: [
        "The office staff at the front desk",
        "The school nurse in the health room",
        "The art teacher down the hall",
      ],
      correct: 0,
    },
    show: {
      prompt:
        "During reading group, Theo's tummy begins hurting and he feels warm on his forehead. After telling his teacher, which school helper matches Theo's health problem?",
      choices: [
        "The office staff for a bus pass",
        "The school counselor for a friendship chart",
        "The school nurse for a temperature check and rest",
      ],
      correct: 2,
      rubric: {
        what: "matching school adults (nurse, counselor, teacher, office staff) to the kinds of problems each helps with and choosing who to go to first",
        notYet: "Matches school helpers randomly without connecting their roles to health, feelings, learning, or office needs.",
        partly: "Matches two or three school helpers accurately and selects the right helper for a new scenario with one cue.",
        yes: "Independently matches nurse, counselor, teacher, and office staff to their problem types and identifies who to visit first in new scenarios.",
      },
    },
  },

  "aivo.sel.2.retell-other-view": {
    materials: "two-sided perspective glasses props, playground disagreement story cards, and 'My side / Their side' speech-bubble mats",
    teach:
      "In almost every playground disagreement, there are two real viewpoints—what happened through YOUR eyes, and what happened through the OTHER child's eyes! Putting on our pretend perspective glasses helps us retell what happened from the other child's side using calm, factual words with zero name-calling. Even when you still see things differently, understanding what the other child was hoping for makes solving the problem together much easier.",
    guided: {
      prompt:
        "Maya waited near the swings counting to twenty while Leo swung higher. When Maya stepped up saying 'Time is up!', Leo frowned and said 'I just climbed on!' Looking through Leo's eyes, what did Leo want?",
      choices: [
        "A full swing turn since he felt he had just climbed on",
        "To stay on the swing all afternoon without letting anyone else play",
        "To make Maya lose count while she stood near the fence",
      ],
      correct: 0,
      hint: "Listen closely to what Leo said—he felt his turn had barely begun.",
    },
    practice: {
      prompt:
        "At kickball, Priya kicked the ball into the grass and ran to first base while Sam caught it on one bounce and called 'Out!' Sam thought they were playing one-bounce outs, while Priya thought only fly balls counted. Retold from Sam's side, why did Sam call 'Out!'?",
      choices: [
        "Sam wanted to stop the kickball game before recess ended",
        "Sam thought one-bounce catches were outs by his rules",
        "Sam forgot which direction first base was on the field",
      ],
      correct: 1,
    },
    sort: {
      prompt: "Match each playground moment to what the OTHER child was most likely wanting.",
      pairs: [
        ["Mateo held onto the chalk box when Nora reached inside", "Wanted to finish his chalk road before colors got mixed"],
        ["Zara called 'Wait!' as Eli stepped onto her hopscotch grid", "Wanted to finish her jump safely without colliding"],
        ["Caleb stepped out of tag when everyone only chased him", "Wanted a fair game where different players got tagged"],
        ["Hana grabbed the stray soccer ball rolling by her shoes", "Wanted to join in and pass the ball back to the group"],
      ],
    },
    check: {
      prompt:
        "Omar built a neat pebble road right at the bottom of the slide, and Tessa slid down and scattered the pebbles with her sneakers. Omar felt frustrated. Which statement accurately retells the event from Tessa's point of view?",
      choices: [
        "Tessa planned from the ladder to ruin Omar's road",
        "Tessa hates pebble roads and wanted sand instead",
        "Tessa was taking a normal slide and did not spot the pebbles",
      ],
      correct: 2,
    },
    reteach:
      "Lay our two speech bubbles side by side! First, tell what Child A noticed and wanted. Next, flip the card over to look from Child B's seat and ask, 'What did Child B see, and what was Child B hoping for?' Using respectful, factual words for both sides shows true perspective-taking—we can understand someone's view without blaming anyone!",
    transfer: {
      setting: "sharing blocks at home",
      prompt:
        "In the living room, Malik takes two long green wooden blocks for his car garage, not realizing his sister Chloe had stacked them beside her chair to finish her zoo fence. Retold from Chloe's side, how did she see what happened?",
      choices: [
        "Chloe did not care about building a wooden zoo fence anymore",
        "Chloe wanted Malik to tear down his entire wooden car garage",
        "Chloe saw Malik take the green blocks she saved for her zoo",
      ],
      correct: 2,
    },
    show: {
      prompt:
        "During recess basketball, Ben grabbed the ball right after Sofia bounced it toward the hoop; Ben thought Sofia was passing it away, while Sofia was lining up her shot. Which retelling clearly shows Sofia's point of view?",
      choices: [
        "Sofia threw the ball over because she wanted tag",
        "Sofia was lining up her shot and felt surprised Ben took it",
        "Sofia refused to share the ball with second graders",
      ],
      correct: 1,
      rubric: {
        what: "retelling a playground disagreement accurately from the other child's point of view and identifying what the other child wanted",
        notYet: "Retells the disagreement only from the first child's side or labels the other child as mean without noticing what they wanted.",
        partly: "Identifies what the other child wanted after an adult asks a guiding perspective question.",
        yes: "Independently retells the disagreement accurately from the other child's point of view and selects or states what the other child wanted.",
      },
    },
  },

  "aivo.sel.2.same-event-different-feelings": {
    materials: "shared-event photo cards (loud school assembly, surprise party, snowy recess, friendly dog), two-character feeling mats, and reason cards",
    teach:
      "Did you know the exact same event can feel amazing to one person and really tough to another—and BOTH feelings are completely real and okay? Imagine a loud pep assembly in the gym with cheering and drums. Amir loves big energy and feels excited, while Owen's ears hurt from booming sounds and he feels overwhelmed. Neither friend is wrong! Our bodies, senses, likes, and past experiences are unique, so understanding why one event brings two feelings helps us treat everyone with respect.",
    guided: {
      prompt:
        "On Tuesday, the class hides behind tables and yells 'Surprise!' for a visit from the school mascot. Lily grins and claps happily, while Kai freezes and covers his ears. What is a respectful reason the same surprise felt different to Lily and Kai?",
      choices: [
        "Kai forgot how to have fun with his second-grade class",
        "Lily is breaking a class rule by clapping during a surprise",
        "Lily enjoys surprises, while sudden shouts startle Kai",
      ],
      correct: 2,
      hint: "Think about how different bodies and ears experience sudden loud noise and surprises.",
    },
    practice: {
      prompt:
        "Heavy rain starts right before lunch, so recess moves indoors to the board-game tables. Rosa cheers because she loves chess and drawing indoors, while Noah sighs because he was hoping to run on the soccer field. Why do Rosa and Noah have different feelings about the exact same rain?",
      choices: [
        "They were hoping for different kinds of recess play",
        "Rosa controls the afternoon weather while Noah does not",
        "Only one of their feelings about rainy recess is allowed",
      ],
      correct: 0,
    },
    sort: {
      prompt: "Match each shared event to two different, understandable feelings people might have.",
      pairs: [
        ["A friendly puppy bounds over wagging its tail at the park", "One child feels delighted; another feels nervous around jumpy dogs"],
        ["The fire-drill bell rings loudly during class", "One child feels calm knowing the routine; another feels startled by the loud bell"],
        ["A substitute teacher visits the room for the day", "One child feels curious about someone new; another feels worried when routines change"],
        ["Deep snow blankets the playground hills", "One child feels thrilled to build snowballs; another feels uncomfortable in cold wet mittens"],
      ],
    },
    check: {
      prompt:
        "During a booming drum assembly in the gym, Mei claps along joyfully while Ezra puts on noise-reducing headphones and sits near the aisle. What is the caring, accurate way to understand Mei and Ezra?",
      choices: [
        "Ezra should take off his headphones so he feels just like Mei",
        "Both feelings fit—Mei enjoys loud drums; Ezra protects his ears",
        "Mei should stop clapping because nobody can enjoy loud music",
      ],
      correct: 1,
    },
    reteach:
      "Place one Event Card right in the middle of the table and set two different feeling faces on either side. Ask first, 'Why might Character A feel great about this moment?' Then ask, 'Why might Character B feel uneasy or overwhelmed by this very same moment?' Remembering our golden rule—different senses, likes, and past experiences bring different honest feelings—makes our classroom safe for everyone!",
    transfer: {
      setting: "at the neighborhood fair",
      prompt:
        "At a weekend fair, Ava feels eager to ride the tall Ferris wheel right away, while Ravi prefers staying on the ground at ring toss because high places make his tummy flip. Why does understanding Ravi's feeling help their friendship?",
      choices: [
        "Ava can tease Ravi until he climbs onto the ride",
        "They can respect each other's comfort and pick fair fun",
        "Ravi has to pretend he loves tall rides anyway",
      ],
      correct: 1,
    },
    show: {
      prompt:
        "During a loud surprise parade in the hallway, Elena waves excitedly while Theo steps back beside the wall covering his ears. Which explanation best shows why one event brought two different feelings?",
      choices: [
        "Different sensory comfort makes loud surprises fun for Elena and tough for Theo",
        "Elena read the morning parade schedule while Theo was not paying attention",
        "One child had the right feeling about parades and the other child had a bad feeling",
      ],
      correct: 0,
      rubric: {
        what: "explaining how one shared event can bring different feelings to two people and naming a respectful reason why",
        notYet: "Assigns the same feeling to both characters or labels one character's feeling as bad or silly.",
        partly: "Places two different feelings for a shared event and names a reason why after one adult prompt.",
        yes: "Independently shows how one event brings different feelings to two people and names a respectful reason (likes, senses, or past experiences).",
      },
    },
  },
};
