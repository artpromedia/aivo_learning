/**
 * K lesson sources — life skills (k12w2-life-k-8, Compass).
 * Authored per skill against the catalogue evidence statements; see README.md.
 * Every task allows an adapted response (pointing, eye-gaze, sign, AAC, or directing a
 * helper's hands); hand-over-hand is recorded in the rubric as a helped answer.
 */
export const lessons = {
  "aivo.life.k.act-out-routine": {
    materials: "a napkin, a paper cup, a pretend cracker and the wastebasket picture card",
    teach:
      "Snack time has a before, a during and an after. Before I eat, I get what I need: a napkin and a cup, and I set them on the table in front of me. During snack, I eat my cracker and sip my drink. After snack, my hands and the table have crumbs, so I wipe with the napkin, then the napkin goes in the wastebasket and the cup goes back on the shelf. Cleanup comes last because there is nothing to clean up until the eating is done. Watch me set the napkin down, pretend to eat, wipe, and drop the napkin in the basket.",
    guided: {
      prompt: "The napkin and cup are already on the table and you have pretended to eat your cracker. There are crumbs on the table. What happens next in our snack routine?",
      choices: ["Get a second napkin and cup for the table", "Wipe the crumbs with the napkin, then put the napkin in the wastebasket", "Eat the napkin"],
      correct: 1,
      hint: "Look at the crumbs. What do we use to make them go away?",
    },
    practice: {
      prompt: "Here are three snack pictures: a napkin going in the wastebasket, a child getting a cup, a child eating. Which picture shows what happens before the eating?",
      choices: ["The napkin going in the wastebasket", "The child eating", "The child getting a cup"],
      correct: 2,
    },
    sort: {
      prompt: "Match each snack object to the part of snack time when we use it.",
      pairs: [
        ["Cup being carried to the table", "Before eating"],
        ["Cracker in a hand near a mouth", "During eating"],
        ["Napkin wiping the table", "After eating"],
        ["Napkin dropping into the wastebasket", "After eating"],
      ],
    },
    check: {
      prompt: "A puppet wipes the table and throws the napkin away, and then starts eating a cracker, dropping new crumbs. Why does that order not work?",
      choices: ["The puppet should eat with a fork", "Wiping before eating leaves new crumbs with nothing to wipe them", "The puppet used the wrong color napkin"],
      correct: 1,
    },
    reteach:
      "Let's do snack with just our hands and three spots on the table. Spot one, on the left, is before: touch the cup and the napkin and slide them to the table. Spot two, in the middle, is during: hold the pretend cracker and take a pretend bite. Spot three, on the right, is after: pick up the napkin, wipe where the crumbs fell, and point to the wastebasket picture so I know where it goes. Before, during, after, left to right. Now you show me the after step: wipe, then point to where the napkin goes.",
    transfer: {
      setting: "at the juice table",
      prompt: "At the party juice table there is a pitcher, cups, a plate of orange slices and a trash can. Which set of pictures shows the juice routine in the right order?",
      choices: ["Drink juice, then pour juice, then throw away the cup", "Pour juice into a cup, drink it, then throw the empty cup away", "Throw the cup away, then pour juice, then drink"],
      correct: 1,
    },
    show: {
      prompt: "Use the napkin, cup and pretend cracker to act out snack time from the start to the cleanup. Which order did you show?",
      choices: ["Get napkin and cup, eat, wipe and put things away", "Wipe the table, eat, then get a cup", "Eat first, then get a napkin, then eat again"],
      correct: 0,
      rubric: {
        what: "arranged and enacted getting the napkin and cup, eating, wiping and disposing, and showed with objects, gesture or AAC that cleanup comes after eating",
        notYet: "Handles the props but the steps come in any order, or the wiping and throwing away are left out.",
        partly: "Shows getting items and eating on their own, and adds the wipe-and-dispose step after the adult points to the crumbs or to the wastebasket picture.",
        yes: "Enacts or directs all three parts in order and shows with a gesture, placement or AAC that wiping comes after the eating is done, with no adult pointing.",
      },
    },
  },
  "aivo.life.k.avoid-danger-labels": {
    materials: "three photo cards (a stove, scissors, a spray bottle) each with a red warning sticker, and the helper's picture card",
    teach:
      "Some things have a warning picture on them. This red sticker with the flame means hot, this one with the pointy triangle means sharp, and this one with the big X means danger, do not touch. When I see a warning picture, my job has two parts. First, I keep my body away: I take a step back and keep my hands to myself. Second, I get a grown-up I know: I tap my helper card or sign help so my helper comes and takes care of it. Look at the stove photo. See the flame sticker? Step back, tap the helper card. We never touch the real hot or sharp thing to find out.",
    guided: {
      prompt: "Here is the scissors photo with the sharp sticker on the blades. You see the sticker. What do we do first?",
      choices: ["Pick up the scissors to check if they are sharp", "Step back and keep our hands away", "Hide the sticker under a cup"],
      correct: 1,
      hint: "Find the pointy triangle sticker. Does it say come close or keep away?",
    },
    practice: {
      prompt: "The spray bottle photo has the danger X sticker and it is sitting on a low shelf you can reach. Who should move it?",
      choices: ["A grown-up helper that you call over", "You, carefully, with two hands", "A younger child who is closer to it"],
      correct: 0,
    },
    sort: {
      prompt: "Match each warning sticker to the thing it is most often found on.",
      pairs: [
        ["Flame sticker", "Hot stove"],
        ["Pointy triangle sticker", "Sharp scissors"],
        ["Big X sticker", "Spray bottle you may not touch"],
      ],
    },
    check: {
      prompt: "A puppet sees the flame sticker on the oven photo. It steps back, but then it just stands there and does not tell anyone. What is still missing?",
      choices: ["Touching the oven to see if it is really hot", "Running away to a different room", "Tapping the helper card or signing help so a grown-up comes"],
      correct: 2,
    },
    reteach:
      "Let's practice the two parts with our bodies and the helper card. I hold up the stove photo. You find the red sticker and put your finger near it, not on the stove, on the sticker. Say or sign hot. Now part one: take one big step back. Good, your hands are away. Part two: tap the helper card, or sign help, or press help on your device. I come over and say I will take care of it. Sticker, step back, call a helper. Now you try with the scissors card: find the sticker, step back, and call me.",
    transfer: {
      setting: "in the pretend kitchen",
      prompt: "In the pretend kitchen a new toy iron has a flame sticker you have never seen on a toy before. A friend reaches for it. What is the safe thing you can do?",
      choices: ["Grab the iron first so your friend cannot", "Keep your hands back and tap the helper card to get a grown-up", "Peel the sticker off so it is just a toy"],
      correct: 1,
    },
    show: {
      prompt: "I will show you a photo with a warning sticker. Point to the sticker, then show me what you do. Which answer shows the safe response?",
      choices: ["Point to the sticker and then touch the item to check", "Walk toward the item and wait", "Point to the sticker, step back, and call a known grown-up with the card, sign or AAC"],
      correct: 2,
      rubric: {
        what: "pointed to the warning on a hot, sharp or danger picture, chose a keep-away response and used sign, card or AAC to contact a designated adult",
        notYet: "Looks at the photo but does not locate the sticker, or reaches toward the pictured item instead of stepping back.",
        partly: "Finds the sticker and keeps away, and calls the helper only after the adult asks who should come.",
        yes: "Finds the sticker, keeps hands and body back, and contacts the helper with card, sign or AAC on their own.",
      },
    },
  },
  "aivo.life.k.choice-board-selection": {
    materials: "a choice board with four activity pictures (puzzle, paint, blocks, books) and the four bins that hold those materials",
    teach:
      "This is our choice board. It shows four things that are open right now: the puzzle, the paint, the blocks and the books. Every picture matches a bin on the shelf. To choose, I look at the pictures, then I point to the one I want, or look at it, or press it on my device. Then I go get the bin with the same picture on it and bring it to my spot. Then I start: for the puzzle, the first thing I do is dump the pieces out. If I want something else that is on the board, I can point to that instead. If I need the bin brought to me, I can ask.",
    guided: {
      prompt: "You looked at the board and pointed to the paint picture. Which bin do you get from the shelf?",
      choices: ["The bin with the blocks picture", "The bin with the paint picture", "Any bin that is closest to you"],
      correct: 1,
      hint: "Look at your finger on the board. Find the bin with the very same picture.",
    },
    practice: {
      prompt: "You picked the blocks and you have the blocks bin at your spot. What is a good first action to begin playing?",
      choices: ["Put the bin back and pick the books", "Open the paint", "Take the blocks out of the bin and set them on the rug"],
      correct: 2,
    },
    sort: {
      prompt: "Match each choice-board picture to the first thing you do when you begin that activity.",
      pairs: [
        ["Puzzle picture", "Tip the pieces out of the frame"],
        ["Paint picture", "Put on the smock"],
        ["Books picture", "Open a book to the first page"],
        ["Blocks picture", "Take blocks out onto the rug"],
      ],
    },
    check: {
      prompt: "You chose the books, but the book bin is on a high shelf you cannot reach. What can you do so your choice still happens?",
      choices: ["Point to the bin or ask on your device so a helper brings it down", "Give up and sit with nothing", "Climb the shelf to reach it"],
      correct: 0,
    },
    reteach:
      "Let's make choosing very small. I hold the choice board right in front of you with only two pictures showing: the puzzle and the blocks. Look at both. Now show me one: point, look hard at it, or press it on your device. You picked the puzzle. I take your hand to the puzzle bin and we touch the matching picture on the bin. Same picture, same bin. We carry it to your spot together. Now you do the very first step: tip the pieces out. Look, choose, get the bin, start. Next time you point to the bin yourself.",
    transfer: {
      setting: "at outdoor recess",
      prompt: "At recess the outdoor board shows balls, chalk and bubbles. You point to the chalk and the helper hands you the chalk bucket. What do you do to begin?",
      choices: ["Hand the bucket back and wait", "Take one piece of chalk out and start drawing on the ground", "Pour the chalk into the ball bin"],
      correct: 1,
    },
    show: {
      prompt: "Look at the choice board with four pictures. Choose one activity, get its bin, and begin. Which answer shows what you did?",
      choices: ["Pointed to one picture, got the matching bin, and started the first action", "Pointed to two pictures at once and waited", "Took the nearest bin without looking at the board"],
      correct: 0,
      rubric: {
        what: "selected one of three or four activity symbols by pointing, eye-gaze, sign or AAC, obtained its materials and began or directed the first action",
        notYet: "Looks at the board without indicating a picture, or takes a bin that does not match the picture indicated.",
        partly: "Indicates a picture clearly, and gets the matching bin or begins the first action only after the adult names which bin to take.",
        yes: "Indicates a picture, obtains or asks for the matching bin, and starts or directs the first action on their own; asking for a different available choice or help reaching counts as yes.",
      },
    },
  },
  "aivo.life.k.come-when-called": {
    materials: "the helper's wave-and-name return cue card, a tape square on the floor marked as the safe spot, and a toy car for the pretend parking lot",
    teach:
      "We have a special return cue just for us. When my helper waves both hands and says my name, that means come back to the safe spot. Our safe spot is this tape square, away from the doorway and away from the pretend cars. Watch: I am near the doorway, my helper waves and says my name, so I turn, walk to the tape square and stand inside it. If I use a walker or a chair, I turn toward the square and show my helper where to take me. This cue is only for my helper and the grown-ups on my card. If someone I do not know calls me, I do not go; I stay close and find my helper.",
    guided: {
      prompt: "You are near the pretend parking lot. Your helper waves both hands and says your name. Where do you go?",
      choices: ["To the tape square, our safe spot", "Closer to the toy cars to see them", "Out the doorway to the hall"],
      correct: 0,
      hint: "Find the tape on the floor. That is the place our cue sends you.",
    },
    practice: {
      prompt: "You are rolling the toy car near the door. A grown-up you have never met calls your name from the hallway. What do you do?",
      choices: ["Go to the new grown-up right away", "Stay where you are and look for your helper", "Follow the car out the door"],
      correct: 1,
    },
    sort: {
      prompt: "Match each thing that happens to what you do about it.",
      pairs: [
        ["Your helper waves both hands and says your name", "Go to the tape square"],
        ["You cannot see your helper anywhere", "Press help on your device or sign help"],
        ["A stranger calls your name", "Stay put and find your helper"],
        ["You are already standing in the tape square", "Stay there and wait"],
      ],
    },
    check: {
      prompt: "At the pretend water edge, your helper gives the wave-and-name cue, but your chair is turned the other way. What can you do?",
      choices: ["Wait for the water to come to you", "Keep looking at the water", "Turn your chair toward the square, or point to the square so your helper moves you there"],
      correct: 2,
    },
    reteach:
      "Let's take the cue in three tiny pieces, very close to the square. Piece one: look at me. I wave both hands and say your name. Piece two: find the square. Point to the tape with your finger or your eyes. Piece three: move. Take one step, or roll one push, or tell me to push you, into the square. Wave, find, move. Now we start only two steps away. I give the cue. You find the square and move into it. Only your helper gives this cue, only you and your helper know it.",
    transfer: {
      setting: "on the playground",
      prompt: "On the playground the safe spot is the blue bench, not a tape square. Your helper gives the wave-and-name cue from the swings. Where do you go?",
      choices: ["To the top of the slide", "To the blue bench and stay there", "Into the parking lot where the cars are"],
      correct: 1,
    },
    show: {
      prompt: "You will play by the pretend parking lot. When your helper gives our cue, show what you do. Which answer shows it?",
      choices: ["Keep playing with the car until the cue is given three times", "Move or direct the helper to move you to the safe spot and stay there", "Walk toward whoever is talking"],
      correct: 1,
      rubric: {
        what: "responded to the designated helper's practiced return cue by moving, or directing mobility support, to the safe place in a mock doorway, parking or water-edge scenario",
        notYet: "Keeps playing after the cue, moves away from the safe spot, or goes toward an unfamiliar adult who calls.",
        partly: "Looks up and turns toward the square at the cue, and reaches it only after the adult points to it or says come here again.",
        yes: "Recognizes the cue, moves or directs support to the safe spot and remains there, and does not respond to the stranger's call in the same way.",
      },
    },
  },
  "aivo.life.k.eat-with-utensils": {
    materials: "a bowl of pretend soup, a plate of play pasta, a regular spoon, a fork, a thick-handle spoon and the spill card",
    teach:
      "Different foods need different tools. Soup is wet, so a spoon scoops it. Pasta pieces are chunky, so a fork can poke them. Some spoons have a big thick handle that is easier to hold; if the thin one keeps sliding, I pick the thick one, and that is a good choice too. I hold my spoon, scoop a small bit so it does not spill over the side, and bring it to my mouth. If something spills, that is okay. I point to the spill or tap the spill card so a helper knows. Watch me scoop a little pretend soup and bring the spoon up without tipping it.",
    guided: {
      prompt: "Here is the bowl of pretend soup. Which tool will scoop the soup so it does not fall through?",
      choices: ["The fork with the pointy ends", "The spoon with the round bowl", "Your fingers"],
      correct: 1,
      hint: "Soup is wet. Which tool has a little cup to hold wet things?",
    },
    practice: {
      prompt: "You try the thin spoon and it slides out of your hand twice. The thick-handle spoon is right there. What is a good choice?",
      choices: ["Switch to the thick-handle spoon that is easier to hold", "Keep using the thin spoon until it stops sliding", "Stop eating"],
      correct: 0,
    },
    sort: {
      prompt: "Match each food or problem to the tool or signal that helps.",
      pairs: [
        ["Pretend soup in a bowl", "Spoon"],
        ["Play pasta pieces on a plate", "Fork"],
        ["Some soup dripped on the table", "Point to it or tap the spill card"],
        ["The spoon handle keeps slipping", "Thick-handle spoon"],
      ],
    },
    check: {
      prompt: "You are scooping play pasta and a few pieces fall onto the table. What do you do about the pieces on the table?",
      choices: ["Pretend it did not happen", "Push them onto the floor", "Point to them or tap the spill card so a helper can wipe"],
      correct: 2,
    },
    reteach:
      "Let's slow the scoop down into three moves with our hands together. Move one: hold. Wrap your fingers around the thick handle; I can put my hand over yours if you want. Move two: dip. Lower the spoon into the bowl and take only a little bit, so the soup stays inside the round part. Move three: lift. Bring the spoon up slowly and level, like a tiny boat. Hold, dip, lift. If a drop falls, we tap the spill card together. Now you do the dip and lift while I keep my hand near, not on.",
    transfer: {
      setting: "at the family dinner table",
      prompt: "At home the bowl has yogurt and there is a small spoon, a big serving spoon and a fork. Which one helps you eat the yogurt comfortably?",
      choices: ["The fork", "The small spoon", "The big serving spoon"],
      correct: 1,
    },
    show: {
      prompt: "Here are the soup, the pasta and the three tools. Pick a tool for the soup and take a few scoops. Which answer shows what you did?",
      choices: ["Chose a spoon that fit your hand, scooped small amounts and signaled any spill", "Chose the fork and tipped the bowl", "Waited for someone else to pick a tool"],
      correct: 0,
      rubric: {
        what: "selected a suitable spoon, fork or adaptive utensil, transferred portions with manageable control and signaled a spill or support need through point, sign or AAC",
        notYet: "Uses hands instead of a tool or picks the fork for the soup, and does not signal when the food lands on the table.",
        partly: "Picks a workable utensil and scoops with adult hand-over-hand help, or signals a spill only after the adult asks what happened.",
        yes: "Picks a utensil that suits the food and their grip, moves portions with their own control, and points, signs or uses AAC about a spill or needed help without prompting; the amount eaten and small spills are not scored.",
      },
    },
  },
  "aivo.life.k.exchange-coin-item": {
    materials: "the classroom store shelf with a sticker, a crayon and an apple each marked with a one-coin tag, large pretend coins and a shopping basket",
    teach:
      "In our classroom store, we use pretend coins to buy. Each thing on the shelf has a tag with a picture of one coin, which means it costs one coin. Here is how buying goes: I look at the shelf and choose what I want by pointing or pressing it on my device. I take one big pretend coin from my basket and hold it out to the shopkeeper. The shopkeeper takes my coin and hands me the thing I chose. Coin goes to the shopkeeper, item comes to me. Watch: I point to the crayon, I give my coin, I get the crayon. These coins are only for our game; they are not real money.",
    guided: {
      prompt: "You pointed to the sticker on the shelf. You have a pretend coin in your hand. What do you do with the coin?",
      choices: ["Put it back in the basket and take the sticker", "Hold it out to the shopkeeper", "Stick it on the shelf"],
      correct: 1,
      hint: "The shopkeeper's hand is open. What goes in it before you get your sticker?",
    },
    practice: {
      prompt: "You gave the shopkeeper your coin after choosing the apple. What should come back to you now?",
      choices: ["Your coin", "Nothing, the game is over", "The apple you chose"],
      correct: 2,
    },
    sort: {
      prompt: "Match each person or thing in the store to its job in the trade.",
      pairs: [
        ["The pretend coin", "Goes to the shopkeeper"],
        ["The crayon with a one-coin tag", "Comes to the shopper"],
        ["Pointing at the shelf", "Shows what the shopper wants"],
        ["The one-coin tag", "Tells how many coins to give"],
      ],
    },
    check: {
      prompt: "A puppet shopper grabs the crayon off the shelf and walks away with the coin still in its pocket. What did the puppet skip?",
      choices: ["Giving the coin to the shopkeeper", "Saying the crayon's color", "Putting the crayon in a bag"],
      correct: 0,
    },
    reteach:
      "Let's make the trade with our two hands. Put a pretend coin in your right hand, or in the cup on your tray. Point to the apple with your other hand or your eyes. Now watch the hands: your coin hand opens and the coin drops into my hand. My other hand picks up the apple and sets it in your hand or your basket. Give, then get. We do it again with the sticker: you choose, you give, I hand it over. Now you lead: show me what you want and give the coin.",
    transfer: {
      setting: "at the pretend bakery",
      prompt: "At the pretend bakery the muffin has a tag showing two coins. You want the muffin. What do you hand to the baker?",
      choices: ["Two pretend coins", "One pretend coin", "The muffin"],
      correct: 0,
    },
    show: {
      prompt: "Shop at the classroom store: choose one marked item, pay with a pretend coin, and take your item. Which answer shows your turn?",
      choices: ["Took the item and kept the coin", "Gave the coin and left without the item", "Showed your choice, gave a coin to the shopkeeper, and received the item"],
      correct: 2,
      rubric: {
        what: "selected a large replica coin, offered it for a clearly marked item and received the item, communicating the choice by pointing, sign or AAC",
        notYet: "Takes the item without offering a coin, or holds the coin without indicating any item.",
        partly: "Indicates an item and hands over the coin after the adult opens a hand or says what do you give me first.",
        yes: "Indicates the item, offers the coin and accepts the item in exchange without prompting.",
      },
    },
  },
  "aivo.life.k.fasten-buttons-zippers": {
    materials: "a practice panel with a large button and buttonhole, a vest with a zipper already started at the bottom, a loop zipper pull, and the open and closed picture cards",
    teach:
      "Fastenings keep our clothes closed so they stay on and keep us warm. Look at this big button. To close it, I push the button sideways through the hole, like a coin going into a slot, and tug the cloth so the button pops out the other side. Now the zipper on this vest: the bottom is already hooked together. I hold the little pull, or the big loop clipped on it, and slide it all the way up to the top until it stops. Then I look: button through, zipper at the top, so the vest is closed. If my fingers get tired, I can hold the loop or tell a helper which part to pull. Open means apart; closed means together.",
    guided: {
      prompt: "The zipper on the vest is hooked at the bottom, and the pull is sitting halfway up. Which way does the pull go to finish closing the vest?",
      choices: ["Down to the bottom", "Up to the very top until it stops", "Sideways across the chest"],
      correct: 1,
      hint: "Closed means all the way together. Is the top of the vest together yet?",
    },
    practice: {
      prompt: "You pushed the big button partway into the hole and it is stuck half in, half out. What makes it come through?",
      choices: ["Pull the button back out and leave it open", "Push the hole over the button and tug the cloth so the button pops through", "Pull the zipper instead"],
      correct: 1,
    },
    sort: {
      prompt: "Match each picture of a fastening to the word that says how it is.",
      pairs: [
        ["Button sitting all the way through its hole", "Closed"],
        ["Zipper pull resting at the very top", "Closed"],
        ["Button hanging beside an empty hole", "Open"],
        ["Zipper pull at the bottom with the sides apart", "Open"],
      ],
    },
    check: {
      prompt: "Look at the practice panel: the button is through the hole, but the zipper pull is still at the bottom and the two sides hang apart. Is the panel open or closed?",
      choices: ["The button is closed but the zipper is still open", "Everything is closed", "Everything is open"],
      correct: 0,
    },
    reteach:
      "Let's do the zipper first because it is one long slide, then the button. Clip the big loop onto the zipper pull so it is easy to grab. Hook a finger through the loop. Hold the bottom of the vest with your other hand, or I will hold it for you. Now slide up, up, up, until the pull bumps the top. Touch the top: closed. Now the button. Hold the button like a coin, aim it at the hole sideways, push, and I tug the cloth so it pops out. Next time you push and I only hold. Now you slide the zipper up.",
    transfer: {
      setting: "in the dress-up corner",
      prompt: "In the dress-up corner a firefighter coat has a big button and a zipper that is already hooked at the bottom. To get the coat ready to wear, what do you do?",
      choices: ["Pull the zipper down and leave the button open", "Push the button through its hole and slide the zipper pull to the top", "Fold the coat and put it on the shelf"],
      correct: 1,
    },
    show: {
      prompt: "Here is the practice panel with the big button and the started zipper. Fasten both, then show me with the picture cards how the panel is. Which answer shows it done?",
      choices: ["Button through the hole, zipper pull at the top, and you point to the closed card", "Button through, zipper left halfway, and you point to the open card", "Both left apart and you point to the closed card"],
      correct: 0,
      rubric: {
        what: "fastened a large button and pulled an already-engaged zipper to its endpoint, using adaptive grips or directing assistance, and indicated the closed or open state by pointing or AAC",
        notYet: "Pulls at the fastenings without the button going through or the pull reaching the top, and does not indicate open or closed when shown the cards.",
        partly: "Completes one fastening alone and the other with the adult's hands on theirs, or finishes both and names the state only after the adult asks open or closed.",
        yes: "Closes the button and slides the zipper to the top, with a grip or by telling the helper which part to hold, and points or uses AAC to show closed without a prompt.",
      },
    },
  },
  "aivo.life.k.fire-drill-routine": {
    materials: "the fire-drill alarm picture, our line-up rope with handles, the exit arrow cards and the photo of the meeting-place tree",
    teach:
      "When the fire alarm sounds, we have a plan and we use the same plan every time. Step one: stop what you are doing, even if it is not finished, and put it down. Step two: come to our line-up rope and hold a handle, or your helper pushes your chair to your place in the line. Step three: we follow the green arrows out the door and down the path to our meeting place, the big tree. Step four: we stay at the tree, outside, until our teacher says it is time to go back in. We never go back inside by ourselves. Look at the tree photo: that is where we wait.",
    guided: {
      prompt: "The alarm picture lights up while you are painting. What is the very first thing you do?",
      choices: ["Finish the painting quickly and put it away", "Put the brush down and go to the rope", "Wash the brush at the sink"],
      correct: 1,
      hint: "Our plan says stop first. What are you holding that needs to be put down?",
    },
    practice: {
      prompt: "The class is at the big tree. A friend says the alarm has stopped, so let's go back to the room. What does our plan say?",
      choices: ["Go back inside with your friend", "Walk to the parking lot", "Stay at the tree until the teacher says we go in"],
      correct: 2,
    },
    sort: {
      prompt: "Match each drill picture to the step of our fire plan it belongs to.",
      pairs: [
        ["Hands setting a toy down on the table", "Stop"],
        ["Hand holding a handle on the rope", "Join the line"],
        ["Green arrow pointing to the door", "Follow the route"],
        ["Class standing by the big tree", "Stay outside"],
      ],
    },
    check: {
      prompt: "During the drill the hallway has a blue arrow and a green arrow pointing different ways. Our practiced route uses green. Which way does our class go?",
      choices: ["The way the green arrow points", "The way the blue arrow points", "Whichever way is shorter"],
      correct: 0,
    },
    reteach:
      "Let's walk the plan with the pictures in our hands, with no alarm sound yet. Card one, hands putting a toy down: you set down the block you are holding. Card two, rope: walk or roll to the rope and touch a handle. Card three, green arrow: we follow one arrow to the door, then stop and find the next arrow. Card four, the tree: we touch the tree photo and stay. Stop, rope, arrows, tree. I will turn the cards over one at a time as you do each step. Now you show me the stay-outside card when we reach the tree.",
    transfer: {
      setting: "in the gym",
      prompt: "The alarm goes off while the class is in the gym, where the exit is a different door. The gym teacher stands by a green arrow at that door. What do you do?",
      choices: ["Run back to our classroom door", "Stop, join the gym line, and follow the green arrow to the meeting tree", "Keep playing until the alarm stops"],
      correct: 1,
    },
    show: {
      prompt: "We will practice the drill. When the alarm picture shows, do our plan. At the tree, point to the picture that shows what we do there. Which answer shows the plan?",
      choices: ["Stop and wait alone in the room for someone", "Stop, join the rope, follow the route, and point to stay outside at the tree", "Walk to the tree and then back inside by yourself"],
      correct: 1,
      rubric: {
        what: "stopped the task, joined the evacuation arrangement, followed the exit route and remained at the meeting place, identifying the stay-outside step by point, sign or AAC",
        notYet: "Keeps working after the alarm picture, or leaves the line or the meeting place without the teacher's signal.",
        partly: "Stops and joins the rope on their own, and follows the arrows or stays at the tree only with the adult's hand or repeated reminders.",
        yes: "Stops, joins the line, follows the practiced route and stays at the tree, and points, signs or uses AAC to show the stay-outside step without being asked twice.",
      },
    },
  },
  "aivo.life.k.follow-picture-schedule": {
    materials: "a three-picture schedule strip (circle time, art, snack), a finished pocket and a pointing star",
    teach:
      "Our schedule strip shows what we do today, in order, from top to bottom: circle time, then art, then snack. The star clip sits next to the picture we are doing right now. When circle time is over, I take the circle picture off the strip and slide it into the finished pocket. Then I move the star down to the next picture, art, and I point to it so I know where to go. When art is done, the art picture goes in the pocket and the star moves to snack. Every time something ends, two moves: picture in the pocket, star to the next one. It is fine to take a moment before we move.",
    guided: {
      prompt: "Circle time just ended. The circle picture is still on the strip. What is the first move?",
      choices: ["Put the snack picture in the pocket", "Take the circle picture off and put it in the finished pocket", "Move the star up to the top"],
      correct: 1,
      hint: "Which activity is finished? That picture is the one that goes in the pocket.",
    },
    practice: {
      prompt: "The circle picture is already in the finished pocket and the star is still beside the empty spot. Which picture do you point to as the next activity?",
      choices: ["Circle time", "Snack", "Art"],
      correct: 2,
    },
    sort: {
      prompt: "Match each thing on the schedule to what it tells you.",
      pairs: [
        ["Picture inside the finished pocket", "That activity is done"],
        ["Picture with the star beside it", "That activity is happening now"],
        ["Picture below the star", "That activity comes next"],
      ],
    },
    check: {
      prompt: "Art is over. Your helper looks at the strip and sees the art picture still on it with the star beside it. Which two moves make the schedule right?",
      choices: ["Put the art picture in the pocket and move the star to snack", "Put the snack picture in the pocket and move the star to art", "Take all the pictures off the strip"],
      correct: 0,
    },
    reteach:
      "Let's work with only two pictures on the strip, art and snack, and your hand on the star. We pretend art just ended. Touch the art picture and say or sign done. Peel it off slowly and drop it in the pocket; listen for it landing. Now hold the star. Slide it down until it sits next to snack. Point to snack. That is where we go. Done, pocket, star, point. Take as long as you need between the steps. Now you move the star and point to the next picture by yourself.",
    transfer: {
      setting: "in the morning at home",
      prompt: "At home the morning strip shows breakfast, teeth, shoes. Breakfast is finished and the breakfast picture went in the pocket. Where does the star go and what do you do next?",
      choices: ["Back to breakfast, and eat again", "Onto teeth, and go brush", "Onto shoes, and skip teeth"],
      correct: 1,
    },
    show: {
      prompt: "Use the strip today through two changes: when circle ends and when art ends. Which answer shows what you did at each change?",
      choices: ["Moved each finished picture to the pocket and pointed to the next activity", "Left the pictures and went where friends went", "Put all three pictures in the pocket at the start"],
      correct: 0,
      rubric: {
        what: "completed or directed two activity changes, marked each finished picture and pointed, signed or used AAC to show the next activity",
        notYet: "Leaves finished pictures on the strip at both changes and does not indicate the next picture when asked where we go.",
        partly: "Marks one change on their own, and the other after the adult taps the pocket or the star.",
        yes: "At both changes puts the finished picture in the pocket and indicates the next activity on their own, in their own time; taking a pause or showing feelings about the change does not lower the score.",
      },
    },
  },
  "aivo.life.k.match-helper-place": {
    materials: "photo cards of our school nurse, our crossing guard and our librarian, plus photos of the health room, the crosswalk, the library and a house",
    teach:
      "People who help us have a place where they do their job. This is a photo of our school nurse, Ms. Ortiz, and this is the health room, where she works, with the cot and the bandage drawer. This is our crossing guard, Mr. Lee, with his stop sign, and this is the crosswalk where he works, at the corner by the school. This is our librarian, Ms. Patel, and this is the library, with the book shelves. When I match, I put the helper's photo next to the place where they do their job. A house is where a person lives, not where they work, so no helper photo goes on the house.",
    guided: {
      prompt: "Here is the photo of our nurse holding a bandage box. Which place photo does she go next to?",
      choices: ["The library with the shelves", "The health room with the cot", "The house with the front door"],
      correct: 1,
      hint: "Look at what she is holding. Which room has the bandage drawer?",
    },
    practice: {
      prompt: "Here is the photo of our crossing guard with the big stop sign. Where does this helper do the job?",
      choices: ["At the crosswalk at the corner", "In the library", "In the health room"],
      correct: 0,
    },
    sort: {
      prompt: "Match each helper photo to the place where they do their job.",
      pairs: [
        ["The school nurse", "Health room"],
        ["The crossing guard", "Crosswalk at the corner"],
        ["The librarian", "Library"],
      ],
    },
    check: {
      prompt: "A puppet puts the librarian's photo on the house picture and says that is where she works. What is the right way to fix it?",
      choices: ["Leave it, because everyone has a house", "Move the librarian's photo to the library photo where the books are", "Put the house photo in the health room pile"],
      correct: 1,
    },
    reteach:
      "Let's look at clues on each photo, one helper at a time. Pick up the crossing guard photo. What is in the hand? A stop sign. Now look at the three place photos and find the one with the white stripes on the road. That is where a stop sign is used. Set the photo on it. Now the librarian: the clue is the cart of books. Which place photo has book shelves? Set the photo there. The house has no shelves of library books and no cot, because a house is for living, not for a job. Now you do the nurse: find the clue, find the place.",
    transfer: {
      setting: "on our neighborhood walk",
      prompt: "On our walk we see the mail carrier with a mail bag. Which photo shows where this helper works?",
      choices: ["The post office with the mail counter", "The swimming pool", "The living room of a house"],
      correct: 0,
    },
    show: {
      prompt: "Here are the three helper photos and four place photos, including the house. Put each helper with the place they work. Which answer shows your matches?",
      choices: ["All three helpers on the house", "Nurse on the library and librarian on the crosswalk", "Nurse on the health room, crossing guard on the crosswalk, librarian on the library, house left empty"],
      correct: 2,
      rubric: {
        what: "matched three community roles to their workplaces by pointing, placement or AAC and kept the home photo separate from the workplaces",
        notYet: "Places helper photos on place photos without using the clues, or puts a helper on the house as their workplace.",
        partly: "Matches two helpers alone and the third after the adult points to a clue in the photo.",
        yes: "Matches all three helpers to their workplaces and leaves the house without a helper, using clues from the photos rather than what the person looks like.",
      },
    },
  },
  "aivo.life.k.money-not-money": {
    materials: "large photo cards of a dollar bill, a quarter and a penny, three real buttons, two game pieces, and two sorting mats labeled money and not money",
    teach:
      "Some round shiny things are money and some are not. Money is what grown-ups give at a store to get things. Look at this quarter photo: it has a face on it, some words and numbers around the edge. This penny photo is copper colored and also has a face and words. This dollar bill is paper with a face and numbers too. Now look at this button: it is round like a coin, but it has little holes in the middle and no face or words. This game piece is red plastic with no words at all. Money has a face, words and numbers; buttons and game pieces do not. I put money on the money mat and the rest on the not-money mat.",
    guided: {
      prompt: "Here is a shiny gray button with four holes in the middle. Which mat does it go on?",
      choices: ["The money mat", "The not-money mat", "In between the two mats"],
      correct: 1,
      hint: "Look at the middle. Does money have holes, or a face?",
    },
    practice: {
      prompt: "Here is the photo of a penny: copper colored, round, with a face and words on it. Which mat?",
      choices: ["The not-money mat, because it is brown", "The not-money mat, because it is small", "The money mat, because it has a face and words"],
      correct: 2,
    },
    sort: {
      prompt: "Match each object to the mat where it belongs.",
      pairs: [
        ["Quarter photo with a face and words", "Money mat"],
        ["Dollar bill photo", "Money mat"],
        ["Red plastic game piece", "Not-money mat"],
        ["Button with holes", "Not-money mat"],
      ],
    },
    check: {
      prompt: "You put the quarter photo on the money mat. Point to the part of the quarter that told you it was money. Which clue is a money clue?",
      choices: ["It is round", "It has a face and words on it", "It is gray"],
      correct: 1,
    },
    reteach:
      "Let's use one clue only: faces. Hold the quarter photo close. Find the face on it and touch the nose. Money has a face. Set it on the money mat. Now hold the button. Look all over it for a face. No face, just holes. Not money. Set it on the not-money mat. Try the game piece: any face? No, so not money. Try the penny photo: there is a face. Money. One object, look for a face, pick the mat. Now you do the dollar bill: look for the face, then tell me the mat.",
    transfer: {
      setting: "in the dress-up purse",
      prompt: "In the dress-up purse you find a photo of a shiny dime, a gold bottle cap and a blue bead. Which one goes on the money mat?",
      choices: ["The gold bottle cap", "The blue bead", "The dime photo with the face and words"],
      correct: 2,
    },
    show: {
      prompt: "Sort all the cards and objects onto the money mat and the not-money mat, then point to the clue on one of your money cards. Which answer shows your sort?",
      choices: ["Dollar, quarter and penny on money; buttons and game pieces on not-money; pointed to a face or words", "Everything round on money", "Buttons on money because they are shiny"],
      correct: 0,
      rubric: {
        what: "sorted currency photos or replicas and buttons or game pieces into labeled groups and pointed or used AAC to show the feature used for one match",
        notYet: "Groups by color or shininess so buttons land with the coins, and does not point to a feature when asked how they knew.",
        partly: "Sorts most items into the right groups and names a feature only after the adult asks what is on the coin.",
        yes: "Sorts every item into the right group and points to the face, words or numbers on a coin or bill on their own.",
      },
    },
  },
  "aivo.life.k.order-three-cards": {
    materials: "three picture cards (getting the paint and brush, painting, washing the brush in the cup), a real brush and a water cup",
    teach:
      "Some things have to happen first or the rest cannot happen. Look at these three cards. One shows a child getting the paint and the brush from the shelf. One shows the child painting. One shows the brush being washed in the cup and put away. Which one is first? Getting the paint, because you cannot paint until you have the paint. Then painting, using the brush you got. Then washing and putting away, because now the brush is dirty. I lay the cards in a row, left to right: get, use, put away. Then I act it out with the real brush: pick up, pretend paint, dip in the cup, put away.",
    guided: {
      prompt: "Here are the three paint cards mixed up. Which card goes first, at the start of the row?",
      choices: ["The child painting", "The brush being washed and put away", "The child getting the paint and brush from the shelf"],
      correct: 2,
      hint: "Can you paint with no brush in your hand? Which card puts the brush in your hand?",
    },
    practice: {
      prompt: "The getting card is first and the painting card is second. The brush is dirty now. Which card finishes the row?",
      choices: ["Washing the brush and putting it away", "Getting a second brush", "Painting again"],
      correct: 0,
    },
    sort: {
      prompt: "Match each paint card to its spot in the row.",
      pairs: [
        ["Getting the paint and brush", "First"],
        ["Painting the paper", "Next"],
        ["Washing the brush and putting it away", "Last"],
      ],
    },
    check: {
      prompt: "A puppet lays the cards as painting, then getting the brush, then washing. Which card is in the spot that does not make sense?",
      choices: ["The painting card, because you cannot paint before you have the brush", "The washing card", "No card, the row is fine"],
      correct: 0,
    },
    reteach:
      "Let's act it out before we touch the cards. Hands empty. Can you paint right now? No brush, so no. Walk to the shelf and pick up the brush: that is the first thing. Put the first card down. Now pretend to paint with the brush you are holding: that is the next thing. Put the next card down. Look at the brush, it is pretend dirty. Dip it in the cup and set it on the shelf: that is the last thing. Put the last card down. Get, use, put away. Now you place the last card where it goes.",
    transfer: {
      setting: "at the play-dough table",
      prompt: "At the play-dough table there are three new cards: rolling the dough, taking the dough out of the tub, and putting the lid back on the tub. Which card is first?",
      choices: ["Rolling the dough", "Taking the dough out of the tub", "Putting the lid back on"],
      correct: 1,
    },
    show: {
      prompt: "Here are the three paint cards and the real brush and cup. Put the cards in order and show the steps with the brush. Which answer shows your row?",
      choices: ["Paint, wash, get the brush", "Get the brush, paint, wash and put away", "Wash, paint, get the brush"],
      correct: 1,
      rubric: {
        what: "chose the starting picture, used its materials in the next scene, and showed what is put away at the end by arranging the cards and acting or directing with objects, gesture or AAC",
        notYet: "Lays the cards in any order and does not connect the brush in the first card to the painting in the second.",
        partly: "Places the first card on their own and orders the rest after the adult asks what the brush looks like now.",
        yes: "Orders all three cards get, use, put away and shows or directs the matching actions with the brush without prompting.",
      },
    },
  },
  "aivo.life.k.pack-unpack-backpack": {
    materials: "a backpack, a three-picture checklist (lunchbox, folder, water bottle), the real lunchbox, folder and water bottle, and the cubby with labeled hooks and shelves",
    teach:
      "My backpack has a checklist, so I always know what goes inside. The list shows three pictures: lunchbox, folder, water bottle. To pack, I look at the first picture, find the real lunchbox, and put it in the bag. Then the folder, then the water bottle. Then I check: I touch each picture and look in the bag for that thing. If a picture has nothing in the bag to match it, something is missing and I go find it or ask. To unpack, I take each thing out and put it where its label is in the cubby: lunchbox on the shelf with the lunchbox picture, folder in the folder slot, bottle on the bottle hook.",
    guided: {
      prompt: "You put the lunchbox and the folder in the backpack. Touch the third picture on the list. What goes in next?",
      choices: ["The water bottle", "A second folder", "Your shoes"],
      correct: 0,
      hint: "Point to the third picture. What does it show?",
    },
    practice: {
      prompt: "It is time to unpack. You take the folder out of the backpack. Where does the folder go in the cubby?",
      choices: ["On the bottle hook", "On the lunchbox shelf", "In the slot with the folder picture"],
      correct: 2,
    },
    sort: {
      prompt: "Match each thing from the backpack to its labeled place in the cubby.",
      pairs: [
        ["Lunchbox", "Shelf with the lunchbox picture"],
        ["Folder", "Slot with the folder picture"],
        ["Water bottle", "Hook with the bottle picture"],
      ],
    },
    check: {
      prompt: "You check the packed bag against the list: lunchbox, yes; folder, yes; water bottle picture, but no bottle in the bag. What does that tell you?",
      choices: ["The bag is finished", "The water bottle is missing and needs to be found", "The folder should come out"],
      correct: 1,
    },
    reteach:
      "Let's pack one picture at a time with the list flat on the table. Put your finger on picture one, the lunchbox. Now find the real lunchbox and set it on top of the picture. Match. Now slide it into the bag. Finger on picture two, the folder. Find it, set it on the picture, slide it in. Finger on picture three, the bottle. Find it, on the picture, in the bag. Now check: touch each picture and peek in the bag. All three there. Now you unpack one thing and carry it to the place with the same picture.",
    transfer: {
      setting: "at the swim bag",
      prompt: "The swim bag has a new list: towel, goggles, swim cap. You packed the towel and the goggles and checked the list. Which thing is still missing?",
      choices: ["The swim cap", "The lunchbox", "A second towel"],
      correct: 0,
    },
    show: {
      prompt: "Pack the backpack from the list, check it, then unpack into the cubby. I have taken one listed thing away. Which answer shows what you did?",
      choices: ["Packed, checked each picture, noticed what was missing, and unpacked each item to its labeled place", "Packed everything within reach and left the bag by the door", "Unpacked into one big pile"],
      correct: 0,
      rubric: {
        what: "packed the listed objects, checked the bag against the picture list, identified the deliberately missing object, and unpacked each to its labeled place by placement or AAC-directed action",
        notYet: "Puts things in or out of the bag without looking at the list and does not notice the missing object.",
        partly: "Packs and unpacks by the pictures and notices the missing object only after the adult asks to touch each picture and look in the bag.",
        yes: "Uses the list to pack, finds the missing object by checking, and unpacks every item to its labeled place or tells the helper exactly where each goes.",
      },
    },
  },
  "aivo.life.k.request-break-card": {
    materials: "a break card, the photo of the beanbag corner marked as the break spot, and a puzzle on the table",
    teach:
      "Everyone needs a pause sometimes. When my body feels wiggly or tired or too full, I can ask for a break, and asking is a good thing to do. This is my break card. To ask, I hand the card to my helper, or press break on my device, or make the break sign. My helper says yes, and I go to the beanbag corner, our break spot, shown in this photo. I rest there, then I come back to the puzzle when I am ready. I can ask for a break before I feel upset; I do not have to wait until I am crying. Watch me hand over the card and point to the beanbag photo.",
    guided: {
      prompt: "You are doing the puzzle and your body feels wiggly. You want to pause. What do you do?",
      choices: ["Knock the puzzle off the table", "Hand your helper the break card or press break", "Keep going and hope it stops"],
      correct: 1,
      hint: "Where is your break card? What do you do with it when you want a pause?",
    },
    practice: {
      prompt: "Your helper says yes to your break. Where do you go for your break?",
      choices: ["Out into the hallway", "To the beanbag corner in the photo", "Under the puzzle table"],
      correct: 1,
    },
    sort: {
      prompt: "Match each thing to the part it plays in taking a break.",
      pairs: [
        ["Break card", "How I ask"],
        ["Pressing break on my device", "How I ask"],
        ["Beanbag corner photo", "Where I go"],
        ["Coming back to the puzzle", "When my break is finished"],
      ],
    },
    check: {
      prompt: "A puppet feels a little tired at the puzzle but is not upset. Can it ask for a break now, or does it have to wait until it is crying?",
      choices: ["It must wait until it is crying", "It can only ask after the puzzle is done", "It can ask now with the card, before it feels upset"],
      correct: 2,
    },
    reteach:
      "Let's put the break card right by your hand and practice when you are calm. Touch the card. Pick it up and put it in my hand, or press break on your device, or make the sign. I say, yes, break. Now point to the beanbag photo. That is where we go. We walk or roll there together and sit for a bit. When you are ready, you show me the puzzle and we come back. Card, yes, beanbag, back. Now you pick up the card and give it to me, just to practice.",
    transfer: {
      setting: "at the dinner table",
      prompt: "At home the break spot is the rocking chair, and the break card is on the fridge. You feel too full of noise during dinner. How do you ask for a break?",
      choices: ["Leave the table without telling anyone", "Point to the break card or sign break, then go to the rocking chair", "Hide under the table"],
      correct: 1,
    },
    show: {
      prompt: "While you work on the puzzle, show me how you ask for a break and where you go. Which answer shows it?",
      choices: ["Pushed the puzzle away and waited", "Walked away without a card or sign", "Gave the break card, signed or pressed break, and pointed to or went to the beanbag spot"],
      correct: 2,
      rubric: {
        what: "used a break card, sign or AAC message to request a pause during a supported task and identified the agreed safe break location",
        notYet: "Shows the need for a pause by leaving or pushing the task away, with no card, sign or AAC request and no indication of the break spot.",
        partly: "Gives the card or presses break after the adult offers the card, and points to the beanbag when asked where to go.",
        yes: "Requests the break with card, sign or AAC on their own, with no visible distress needed, and points to or goes to the beanbag corner; the break is always given.",
      },
    },
  },
  "aivo.life.k.sort-coins-tray": {
    materials: "enlarged penny, nickel, dime and quarter examples, a sorting tray with one coin picture in each of four spaces, and a cup of large coin cards to sort",
    teach:
      "There are four kinds of coins, and the tray has one space for each kind. The penny is the copper-brown one with the man with the beard. The nickel is silver with a man with a ponytail and a smooth edge. The dime is silver, small, with a man with short hair and a torch on the back. The quarter is silver, big, with an eagle or a state picture on the back. To sort, I hold a coin card and look at the color, the face and the back, then put it in the space with the matching picture. Size alone can trick you, because the dime is smallest but it is not worth the least, so I check the face too.",
    guided: {
      prompt: "Here is a coin card that is copper-brown with a bearded man on it. Which tray space does it go in?",
      choices: ["The nickel space", "The penny space", "The quarter space"],
      correct: 1,
      hint: "Look at the color. Which tray picture is brown instead of silver?",
    },
    practice: {
      prompt: "Here is a silver coin card with a torch on the back. It is the smallest coin. Which space does it match?",
      choices: ["The quarter space", "The penny space", "The dime space"],
      correct: 2,
    },
    sort: {
      prompt: "Match each coin to the clue that helps you find its tray space.",
      pairs: [
        ["Penny", "Copper-brown color"],
        ["Nickel", "Silver with a smooth edge and a ponytail"],
        ["Dime", "Tiny silver coin with a torch on the back"],
        ["Quarter", "Big silver coin with an eagle on the back"],
      ],
    },
    check: {
      prompt: "The quarter space has four coin cards in it: three show the eagle on the back, and one shows the torch. Which card does not belong in that space?",
      choices: ["The one with the torch, which is a dime", "One of the eagle cards", "They all belong"],
      correct: 0,
    },
    reteach:
      "Let's sort two kinds at a time, starting with the easiest clue: color. I put only the penny space and the quarter space in front of you. Hold a coin card. Is it brown or silver? Brown goes in the penny space, silver goes in the quarter space. Now I swap in the dime space next to the quarter space, both silver. Now we look at the back: torch means dime, eagle means quarter. Turn the card over, find the picture, place it. Color first, then the back. Now you sort one silver card by looking at its back.",
    transfer: {
      setting: "at the pretend bank",
      prompt: "At the pretend bank the tray spaces are labeled with coin photos, but the coins are mixed in one big jar. You pull out a small silver coin with a torch on the back. Which labeled slot does it go in?",
      choices: ["The nickel slot", "The dime slot", "The penny slot"],
      correct: 1,
    },
    show: {
      prompt: "Sort the cup of coin cards into the four tray spaces, then find the one coin I put in the wrong space. Which answer shows your work?",
      choices: ["Put each coin with its matching picture by color and face, and pointed to the mismatched coin", "Sorted by size, biggest to smallest, in a row", "Put all the silver coins in one space"],
      correct: 0,
      rubric: {
        what: "matched enlarged penny, nickel, dime and quarter examples to sample spaces using visible features and identified one mismatched coin by pointing or AAC",
        notYet: "Places coin cards in spaces without matching the pictures, or sorts only by big and small so silver coins mix together.",
        partly: "Sorts pennies and quarters on their own and sorts dimes and nickels, or finds the mismatched coin, after the adult says look at the back.",
        yes: "Sorts all four kinds using color, face or back pictures and points to the mismatched coin without a prompt.",
      },
    },
  },
  "aivo.life.k.stay-with-group": {
    materials: "the travel ring with handles, a buddy picture card, the pause card and the tape marks along our hallway route",
    teach:
      "When our class goes somewhere together, we have an outing plan so nobody gets separated. Everyone holds a handle on the travel ring, or holds hands with their buddy, or rides beside the helper's hand on the chair. We walk along the tape marks in the hallway. If I need to stop, for my shoe or because I am tired, I show the pause card or press pause, and the whole group waits. When the stop is over, I go back to my same handle, the blue one, and we go on. My buddy is Sam; I check that Sam is next to me. Watch me hold my handle, show the pause card, and then find my blue handle again.",
    guided: {
      prompt: "The group is about to walk down the hallway on the tape marks. Where are your hands as you go?",
      choices: ["On your handle of the travel ring or in your buddy's hand", "In your pockets, walking behind the group", "Touching the walls as you go"],
      correct: 0,
      hint: "Find your blue handle on the ring. That is your spot.",
    },
    practice: {
      prompt: "Halfway down the hall your shoe comes untied and you need to stop. What do you do so the group does not leave you?",
      choices: ["Sit down and fix it without telling anyone", "Show the pause card or press pause so the group waits", "Let go and catch up later"],
      correct: 1,
    },
    sort: {
      prompt: "Match each part of our outing plan to what it is for.",
      pairs: [
        ["Travel ring handle", "Keeps me with the group"],
        ["Buddy card", "Shows who walks beside me"],
        ["Pause card", "Tells the group to wait"],
        ["Tape marks on the floor", "Shows the route we walk"],
      ],
    },
    check: {
      prompt: "The group stopped for a water break and now it is time to go. Which spot do you return to?",
      choices: ["Any handle that is free", "The front of the line by the teacher", "Your own blue handle next to your buddy"],
      correct: 2,
    },
    reteach:
      "Let's practice with a very short route, just four tape marks long. Put your hand on the blue handle; I will put a sticker on it so it is easy to find. Look at your buddy card and look at Sam. Sam is here. We walk to the second tape mark. Now I say pause and we all stop. You let go to pretend to fix your shoe. Now find the blue sticker and put your hand back on. Check Sam is beside you. We walk two more marks. Handle, buddy, pause, back to the handle. Now you show me the pause card and then find your handle.",
    transfer: {
      setting: "at the farm field trip",
      prompt: "At the farm there are no tape marks, just a path, and the group stops to see the goats. When the helper says time to go, what do you do?",
      choices: ["Stay by the goats a little longer by yourself", "Walk toward the barn to look for more animals", "Go back to your handle or your buddy's hand before the group walks on"],
      correct: 2,
    },
    show: {
      prompt: "We will walk the practice route with one planned stop. Show how you stay with the group, how you ask for a pause, and how you rejoin. Which answer shows it?",
      choices: ["Walked ahead of the group alone", "Held your handle or buddy, used the pause card when you needed it, and went back to your spot after the stop", "Let go at the stop and did not come back to the ring"],
      correct: 1,
      rubric: {
        what: "used the agreed buddy, travel ring, proximity cue or mobility support to stay with the group on a practice route, signaled a needed pause with point, sign or AAC, and rejoined the designated position after a planned stop",
        notYet: "Leaves the ring or buddy during the walk, or wanders during the stop and does not return to the group position.",
        partly: "Stays with the ring while walking and rejoins the handle after the stop only when the adult points to it or calls their name.",
        yes: "Keeps hold of the handle or buddy, uses the pause card or AAC when a stop is needed, and returns to their own position after the stop on their own.",
      },
    },
  },
  "aivo.life.k.stop-at-signal": {
    materials: "a tape line for the pretend curb, the helper's flat-hand stop cue card, the go cue card and a pair of footprint mats at the waiting spot",
    teach:
      "At the edge of a curb or a doorway, we stop and wait before we go on. My helper and I have a stop cue: my helper holds up a flat hand and says stop. When I see the flat hand, I stop right where the footprint mats are, before the tape line, and I stay there. I do not step past the line, even if the other side looks fun. I wait until my helper gives the next cue, a thumbs-up and the word go. Then I move. Watch: I walk toward the tape, my helper shows the flat hand, I stop on the footprints, I wait, thumbs-up, go. If I use a chair, my helper stops the chair on the footprints and I point to show that is the waiting place.",
    guided: {
      prompt: "You are walking toward the pretend curb and your helper holds up a flat hand. What do you do?",
      choices: ["Stop on the footprint mats before the tape line", "Step over the tape line and wait there", "Turn around and go back to the start"],
      correct: 0,
      hint: "Find the footprints on the floor. That is where your feet stop.",
    },
    practice: {
      prompt: "You are standing on the footprints at the curb. Your helper has not given any new cue yet, and a ball rolls across the tape line. What do you do?",
      choices: ["Chase the ball across the line", "Stay on the footprints until your helper gives the go cue", "Ask a friend if you can go"],
      correct: 1,
    },
    sort: {
      prompt: "Match each cue or place to what it means at the curb.",
      pairs: [
        ["Flat hand with the word stop", "Stop and wait"],
        ["Thumbs-up with the word go", "Move across"],
        ["Footprint mats", "The waiting place"],
        ["The tape line", "The edge you do not cross yet"],
      ],
    },
    check: {
      prompt: "At the doorway, a puppet sees the flat hand but keeps walking through the door because it hears music on the other side. Where should the puppet have waited?",
      choices: ["On the other side of the door, by the music", "In the middle of the doorway", "On the footprints before the doorway line"],
      correct: 2,
    },
    reteach:
      "Let's start on the footprints instead of walking to them. Stand or sit right on the footprints. Touch the tape line with your toe or point to it: that is the edge. I hold up the flat hand. Freeze and say stop, or sign stop. Now we wait; I count three slow claps. Here is the thumbs-up: go. Step or roll over the line. Now we go back and start one step away from the footprints. I give the flat hand and you walk to the footprints and stop. Flat hand means stop here, thumbs-up means now you can go.",
    transfer: {
      setting: "at the real crosswalk",
      prompt: "At the real crosswalk outside, there is no tape line, but there is a curb edge. Your helper gives the flat-hand cue. Where do you wait?",
      choices: ["Back from the edge of the curb, next to your helper", "With your toes over the curb in the street", "On the other side of the street"],
      correct: 0,
    },
    show: {
      prompt: "Walk toward the pretend curb. Your helper will give our cues. Show what you do and point to the waiting place. Which answer shows it?",
      choices: ["Stopped on the footprints at the flat hand, waited, and moved only at the thumbs-up", "Stopped past the tape line", "Went when a friend said go"],
      correct: 0,
      rubric: {
        what: "responded to the agreed stop cue at a mock curb or doorway, remained at the waiting point, moved only after the designated helper's next cue and pointed or used AAC to show the waiting place",
        notYet: "Continues past the tape line after the flat hand, or leaves the footprints before the go cue.",
        partly: "Stops at the cue and stays, and points to the waiting place or waits for the go cue only after a reminder from the adult.",
        yes: "Stops on the footprints at the flat hand, waits through the pause, goes only at the helper's thumbs-up, and indicates the waiting place on their own.",
      },
    },
  },
  "aivo.life.k.use-help-card": {
    materials: "a help card, a puzzle missing one piece, a glue stick with a cap that is stuck, and a crayon box",
    teach:
      "Sometimes a task cannot be finished because something is missing or something is stuck. That is when I ask for help. I do not have to use words; I can hold up my help card, press help on my device, make the help sign, or tap a grown-up's arm. Then I point to the part that needs help, so the helper knows exactly what to do. Look at this puzzle: every piece is in except one, and the last piece is nowhere. I hold up my help card and point to the empty hole. My helper looks and finds the piece. Asking for help makes the task possible again.",
    guided: {
      prompt: "You are gluing and the cap of the glue stick will not come off no matter how you twist it. What do you do?",
      choices: ["Put the glue stick away and stop gluing", "Hold up the help card and point to the stuck cap", "Bite the cap"],
      correct: 1,
      hint: "Which part is stuck? Show me that part after you show me your card.",
    },
    practice: {
      prompt: "You hold up the help card and your helper comes over. The crayon box is empty and you want to color. How do you show what you need?",
      choices: ["Point to the empty crayon box", "Point to the window", "Hand the helper the help card again and wait"],
      correct: 0,
    },
    sort: {
      prompt: "Match each stuck task to the part you would point to when you ask for help.",
      pairs: [
        ["Puzzle with a hole and no last piece", "The empty hole"],
        ["Glue stick that will not open", "The stuck cap"],
        ["Crayon box with no crayons inside", "The empty box"],
      ],
    },
    check: {
      prompt: "A puppet cannot open its snack bag. It sits and says nothing and does not show a card. Will the helper know the puppet needs help?",
      choices: ["Yes, helpers always know", "No, the puppet needs to show the help card, sign or press help, and point to the bag", "Yes, if the puppet waits long enough"],
      correct: 1,
    },
    reteach:
      "Let's put the help card right under your hand and use the puzzle. Put every piece in except the last one. Look, one hole. Touch the hole. Now lift the card, or press help, or tap my arm. I come over. Point to the hole. I say, you need the last piece, and I hand it to you. Card, then point. Let's try the glue stick: twist, it is stuck. Card up, point to the cap. I open it. Now you ask for help with the empty crayon box: card, then point.",
    transfer: {
      setting: "in the lunchroom",
      prompt: "In the lunchroom your milk carton will not open and the lunch helper is a different grown-up than usual. How do you ask?",
      choices: ["Wait until lunch is over", "Open it with your teeth", "Show the help card or sign help to the lunch helper and point to the carton"],
      correct: 2,
    },
    show: {
      prompt: "Here is a task with something missing. Show how you ask for help and what you point to. Which answer shows your request?",
      choices: ["Waited quietly for someone to notice", "Used the help card, sign, gesture or AAC and pointed to the missing or stuck part", "Pushed the task off the table"],
      correct: 1,
      rubric: {
        what: "used a help card, sign, gesture or AAC to request assistance on a task with a missing material or unclear action, and pointed to the part needing help",
        notYet: "Stops working or pushes the task away without a card, sign or AAC request, and does not indicate the part that is stuck.",
        partly: "Requests help after the adult slides the help card closer or asks do you need something, and points to the part when asked.",
        yes: "Requests help with card, sign, gesture or AAC on their own and points to the exact part that needs help; no spoken words are required.",
      },
    },
  },
  "aivo.life.k.wash-dry-hands-routine": {
    materials: "the five handwashing picture cards (water, soap, scrub, rinse, dry), the sink, the soap pump, paper towels and the scrub song card",
    teach:
      "Before we eat and after we use the toilet, we wash our hands, and the pictures by the sink show how. Picture one: turn on the water and get both hands wet. Picture two: one push of soap. Picture three: scrub, rubbing palms, backs and between the fingers while we sing the scrub song all the way through; the song tells us how long, so we do not stop early. Picture four: rinse until the bubbles are all gone. Picture five: dry with a paper towel and drop it in the bin. Watch me do all five with the cards. If the pump is hard to push or the towel is out of reach, I point or press help.",
    guided: {
      prompt: "Your hands are wet and you pushed the soap pump once. Point to the picture that shows what comes next.",
      choices: ["The drying picture", "The scrubbing picture with the song", "The water picture again"],
      correct: 1,
      hint: "You have soap on your hands. What do we do with soap to make bubbles?",
    },
    practice: {
      prompt: "You scrubbed through the whole song and there are bubbles all over your hands. What is the next picture?",
      choices: ["Dry with the paper towel", "Add more soap", "Rinse the bubbles off under the water"],
      correct: 2,
    },
    sort: {
      prompt: "Match each handwashing picture to its place in the routine.",
      pairs: [
        ["Hands under running water, no soap yet", "Wet"],
        ["Hands rubbing with bubbles while the song plays", "Scrub"],
        ["Bubbles running off under the water", "Rinse"],
        ["Hands in a paper towel", "Dry"],
      ],
    },
    check: {
      prompt: "A puppet gets its hands wet, scrubs for a tiny second, and reaches for the towel with bubbles still on its hands. Which two pictures did the puppet skip or cut short?",
      choices: ["The scrub song and the rinse", "The water and the soap", "The dry and the water"],
      correct: 0,
    },
    reteach:
      "Let's do the routine with the cards in a row on the sink edge and tap each card as we go. Tap water: turn it on, hands under. Tap soap: one push, I can push with you if the pump is stiff. Tap scrub: rub palm to palm, then the backs, then fingers in between, and I sing the song slowly while you rub; we stop when the song ends. Tap rinse: hands under until no bubbles. Tap dry: towel, rub, into the bin. Now you tap the next card and do that step; I will tap the ones before it.",
    transfer: {
      setting: "at the picnic hand pump",
      prompt: "At the picnic there is no sink, just a water jug with a spout, a soap bottle and a stack of napkins. It is time to eat. Which order gets your hands clean?",
      choices: ["Napkin, soap, water", "Water from the spout, soap, scrub through the song, rinse, dry with a napkin", "Soap only, then eat"],
      correct: 1,
    },
    show: {
      prompt: "It is time for snack. Wash and dry your hands at the sink using the pictures. Which answer shows your routine?",
      choices: ["Wet and dry only", "Soap and scrub, then dry with bubbles still on", "Wet, soap, scrub through the whole song, rinse until clear, dry, towel in the bin"],
      correct: 2,
      rubric: {
        what: "followed accessible cues to wet, soap and lather, scrub thoroughly for the health-duration cue, rinse and dry at a before-food or after-toilet routine point, and signaled support needs with point, sign or AAC",
        notYet: "Puts hands under the water and dries, with no soap or scrub, and does not signal when the pump or towel is out of reach.",
        partly: "Does the steps in order with the adult tapping each card or doing a step hand-over-hand, or scrubs only part of the song until reminded.",
        yes: "Does or directs every step in order, scrubs through the whole song at their own pace, rinses until the bubbles are gone, dries, and asks for help with the pump or towel when needed.",
      },
    },
  },
};
