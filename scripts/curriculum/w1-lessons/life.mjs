/**
 * Wave 1 lesson sources — Life Skills, Grades 1–2 (k12w2-life-k-8, Compass).
 * Authored per skill against the Wave 1 manifest and evidence statements.
 * Every task honors adapted access (pointing, eye-gaze, switch scan, sign, AAC,
 * mobility aids, adaptive closures, and adult-supported routines). Nothing is timed.
 */
export const lessons = {
  // ─────────────────────────────── GRADE 1 ───────────────────────────────

  "aivo.life.1.find-places-map": {
    materials: "a fictional neighborhood picture map, four symbol legend cards (home, school, store, park), and a small character token",
    teach:
      "A neighborhood map is a tiny bird's-eye picture that shows where familiar places sit. In the corner sits a legend, which is a key that matches each symbol to its place: a little house means home, a bell building means school, a shopping basket means the store, and a green tree with a swing means the park. When our story character Leo plans an outing, we check the legend first and then slide our finger or gaze to find that exact symbol on the map. That way we can tell where Leo is now and pick the right next stop.",
    guided: {
      prompt: "Look at the map legend showing a house for home, a bell for school, a basket for the store, and a tree for the park. Leo's snack bag is empty and he wants to buy apples. Which map symbol should we find next?",
      choices: [
        "The tree and swing symbol for the park",
        "The shopping basket symbol for the store",
        "The school bell symbol for the school",
      ],
      correct: 1,
      hint: "Think about which neighborhood place lets Leo buy apples, then match that place to its picture in the legend.",
    },
    practice: {
      prompt: "On the fictional map, Maya starts at the little house symbol and walks two blocks to a building marked with a bell. Where did Maya arrive?",
      choices: [
        "At the school",
        "At the neighborhood park",
        "At the corner grocery store",
      ],
      correct: 0,
    },
    sort: {
      prompt: "Match each picture from the neighborhood map legend to the familiar place it stands for.",
      pairs: [
        ["Small house with a chimney", "Home"],
        ["Building with a bell on top", "School"],
        ["Basket filled with groceries", "Store"],
        ["Green tree beside a swing", "Park"],
      ],
    },
    check: {
      prompt: "Devon points to the tree symbol on the map and says that is where his family buys milk. How can we use the legend to check Devon's idea?",
      choices: [
        "Guess that every green shape on a map sells groceries",
        "Turn the map upside down until the tree looks like a roof",
        "Check the legend to see that the tree means park while the basket marks the store",
      ],
      correct: 2,
    },
    reteach:
      "Let's slow down and match one legend card at a time right on top of the map. First, pick up the house legend card and hold it next to the tiny house on the map—same picture, same place: home! Next, hold the shopping basket card beside the store on the map—same picture, same place: store! Using the legend like a matching game means you never have to guess what a symbol stands for. Touch or use your AAC symbol for the basket when we look for a place to buy snacks.",
    transfer: {
      setting: "at the weekend community map board",
      prompt: "At a neighborhood fair, a big map board shows a blue slide for the playground, a book for the library, and a bench for the picnic lawn. If Sam wants to borrow a storybook, which picture on the board marks the spot to go?",
      choices: [
        "The blue slide picture",
        "The wooden bench picture",
        "The open book picture",
      ],
      correct: 2,
    },
    show: {
      prompt: "Follow Leo's outing from the little house to the bell building, and then pick his next map stop to buy a banana with his caregiver. Which symbol completes the trip?",
      choices: [
        "The shopping basket symbol where food is sold",
        "The little house symbol where Leo already started",
        "The green tree symbol where children swing",
      ],
      correct: 0,
      rubric: {
        what: "matching familiar destinations to neighborhood map legend symbols and choosing a needed next stop",
        notYet: "Points to places on the map at random or selects symbols without checking the legend key.",
        partly: "Matches home, school, store, and park on the map after an adult points to the legend box first.",
        yes: "Uses the legend independently by pointing, gaze, or AAC to locate all four destinations and pick the store for buying a snack.",
      },
    },
  },

  "aivo.life.1.read-community-symbols": {
    materials: "four local public sign cards (restroom, exit, stop, crosswalk) and matching picture-action cards",
    teach:
      "Public buildings and streets post clear picture signs so everyone can tell what a place or boundary means without reading long paragraphs. A red eight-sided STOP sign tells walkers and drivers to halt and check before moving. A person-walking-between-lines sign shows a crosswalk where you cross with an adult. A green or red EXIT sign marks a doorway leading safely outside, and a restroom symbol shows where toilets and sinks are located. Because signs can look slightly different in different towns, we always check the local signs posted in our own neighborhood.",
    guided: {
      prompt: "You are visiting the museum with your class and you need to wash your hands and use the toilet. Which public sign on the hallway wall helps you find the right door?",
      choices: [
        "The red eight-sided stop sign",
        "The black-and-white crosswalk lines sign",
        "The restroom symbol sign showing figures by a door",
      ],
      correct: 2,
      hint: "Look for the indoor hallway sign that points people to sinks and toilets.",
    },
    practice: {
      prompt: "While walking along the sidewalk with your caregiver, you reach a corner pole showing a person stepping across white stripes. What does that local sign tell you?",
      choices: [
        "This corner is the marked place to stop, look with an adult, and cross",
        "This doorway leads into a quiet library reading room",
        "This spot is a parking space for bicycles only",
      ],
      correct: 0,
    },
    sort: {
      prompt: "Match each everyday community sign to the helpful message it gives people nearby.",
      pairs: [
        ["Red eight-sided STOP sign", "Halt and wait before moving ahead"],
        ["Illuminated EXIT sign over a door", "Way to leave the building"],
        ["Crosswalk walking-person sign", "Marked street crossing spot"],
        ["Restroom figure sign", "Place with toilets and handwashing sinks"],
      ],
    },
    check: {
      prompt: "During a pretend grocery trip, Aria sees a glowing EXIT sign above a back doorway while she is still shopping with her dad. What does that sign mean?",
      choices: [
        "Free fruit samples are handed out behind that door",
        "That doorway is a way out of the building, not a shopping aisle",
        "Everyone must sit down on the floor right under the light",
      ],
      correct: 1,
    },
    reteach:
      "Let's pair each sign with a simple body cue or AAC card so it sticks in your memory. Hold up the red STOP card and show a flat palm: pause right here. Hold up the crosswalk card and tap two fingers like walking feet: cross here with my adult. Hold up the EXIT card and point toward the outside door: way out. Hold up the restroom card and show the bathroom sign or AAC button: toilet and sink inside. One sign, one clear job!",
    transfer: {
      setting: "at the neighborhood swimming pool",
      prompt: "At the community pool lobby, your helper asks where the class will leave the building when swim time ends. Which sign above the hallway doors should you point to?",
      choices: [
        "The sign with a locker key picture",
        "The bright EXIT sign over the main glass doors",
        "The sign showing a water fountain cup",
      ],
      correct: 1,
    },
    show: {
      prompt: "You and your adult helper walk up to a street corner with a red octagon sign facing the path. What is the safest context-matching action to pick?",
      choices: [
        "Keep rolling or stepping straight into the lane without pausing",
        "Turn back around and head inside the nearest store",
        "Halt at the curb edge and check traffic with your helper",
      ],
      correct: 2,
      rubric: {
        what: "interpreting restroom, exit, stop, and crosswalk symbols and choosing a matching safe action",
        notYet: "Confuses indoor and street signs or picks actions unrelated to the posted symbol.",
        partly: "Matches all four symbols to their meanings and chooses a fitting action after one spoken or visual cue.",
        yes: "Accurately pairs each verified local sign with its meaning and chooses a safe, context-matching action via pointing, sign, or AAC.",
      },
    },
  },

  "aivo.life.1.walk-school-route": {
    materials: "picture route cards with school landmarks (water fountain, hallway mural, office door, library sign), a wet-floor cone card, and a help AAC card",
    teach:
      "A picture route card works like a recipe for moving through our school building, whether you walk, roll in a wheelchair, or use a walker. Each box shows a big landmark you will spot along the hallway—first the blue water fountain, next the painted rainbow mural, and then the glass door of the school office. At every hallway corner, we look at the next picture on our card before turning. And if something unexpected blocks our path—like a custodian's wet-floor cone or a closed gate—we stop right there and signal our adult helper instead of squeezing past on our own.",
    guided: {
      prompt: "Your school route card to the library shows: 1) Blue water fountain, 2) Turn right at the yellow fish mural, 3) Green library door. You just passed the blue water fountain. What landmark do you look for next?",
      choices: [
        "The yellow fish mural where you turn right",
        "The cafeteria lunch counter downstairs",
        "The outdoor playground swing set",
      ],
      correct: 0,
      hint: "Put your finger on box 1, the water fountain, and slide one space over to box 2.",
    },
    practice: {
      prompt: "You are following your picture card toward the school office with a helper watching nearby, and you see orange cones and caution tape blocking the hall ahead. What should you do?",
      choices: [
        "Step under the yellow tape to keep following the same hallway",
        "Stop at the cones and signal or use AAC to tell your helper the path is blocked",
        "Walk into an unfamiliar empty classroom without checking in",
      ],
      correct: 1,
    },
    sort: {
      prompt: "Match each item on a school route walk to how it helps you reach your destination safely.",
      pairs: [
        ["Picture route card", "Shows landmarks in order from start to finish"],
        ["Hallway rainbow mural", "Landmark that marks where to turn"],
        ["Orange wet-floor cone", "Warning to pause and check with an adult"],
        ["Help card or AAC button", "Way to tell a helper about a blocked path"],
      ],
    },
    check: {
      prompt: "At a two-way hallway corner, Noah stops looking at his route card and simply follows a taller fifth-grader down the left hall. Why might Noah miss the library?",
      choices: [
        "Because fifth-graders never borrow books from the library",
        "Because the hallway lights are too bright on the left side",
        "Because another student might be heading to a completely different room",
      ],
      correct: 2,
    },
    reteach:
      "Let's trace our mini hallway on the tabletop with just three landmark cards in a neat line. Touch card one, the classroom door—that is where we start. Slide your finger to card two, the trophy case—that is our turning clue! Now slide to card three, the library owl sign—we made it! Now watch what happens when I put a little red stop cone right in front of card two: our finger freezes, and we tap our help card so a grown-up shows us a safe way around.",
    transfer: {
      setting: "heading to the school nurse's room",
      prompt: "Your route card to the nurse's office shows: red exit sign, green plant pot, white door with a blue bandage sticker. You reach the green plant pot at a corner. Which door should you look for next?",
      choices: [
        "The white door with the blue bandage sticker",
        "The gym double doors with basketball posters",
        "The art storage closet marked Staff Only",
      ],
      correct: 0,
    },
    show: {
      prompt: "Halfway along your picture route to the main office, a rolling book cart completely blocks the ramp you need. Show or pick your safest response.",
      choices: [
        "Push the heavy book cart out of the way by yourself",
        "Pause safely in front of the cart and signal an adult helper for a clear route",
        "Turn around and leave the building through the side door",
      ],
      correct: 1,
      rubric: {
        what: "following an accessible indoor picture route card, identifying the next landmark, and signaling a blocked path",
        notYet: "Moves past hallway choice points without consulting the route card or tries to bypass a pictured barrier without signaling.",
        partly: "Identifies the next landmark with a pointer cue and signals a blocked route when prompted by an adult.",
        yes: "Uses the route card independently to name or point to each next landmark and stops to signal an unexpected obstacle via gesture, sign, or AAC.",
      },
    },
  },

  "aivo.life.1.brush-teeth-timer": {
    materials: "an oversized dental model, clean practice toothbrush, three surface picture cards (outside, inside, chewing tops), and a two-minute visual sand timer or song card",
    teach:
      "Brushing our teeth keeps every side clean and healthy, not just the front teeth people see when we smile! Every tooth has three surfaces to brush gently: the smooth outside facing our cheeks, the inside facing our tongue, and the bumpy chewing tops where food gets mashed. A two-minute visual sand timer or favorite two-minute brushing song helps us move steadily across all three areas—top and bottom—without rushing or skipping the back teeth. You can hold the brush yourself, use an easy-grip handle, or point and use AAC to direct a helper through each zone.",
    guided: {
      prompt: "You just finished gently brushing the smooth outside surfaces of the front and back teeth on our dental model, and half the sand is still in the two-minute timer. Which surfaces still need gentle brushing?",
      choices: [
        "Only the very front two teeth a second time",
        "The inside surfaces near the tongue and the bumpy chewing tops",
        "None—stop brushing and put the toothbrush away early",
      ],
      correct: 1,
      hint: "Remember our three surface cards: outside is done, so check the other two cards!",
    },
    practice: {
      prompt: "Why is a two-minute visual timer or brushing song helpful during toothbrushing?",
      choices: [
        "It tells you to scrub as hard as possible on one tooth",
        "It makes the toothpaste change color in the sink",
        "It guides steady, gentle brushing across all tooth surfaces until every zone is covered",
      ],
      correct: 2,
    },
    sort: {
      prompt: "Match each part of our toothbrushing guide to the job it does during the routine.",
      pairs: [
        ["Outside surface card", "Smooth sides facing the lips and cheeks"],
        ["Inside surface card", "Sides facing the tongue and roof of the mouth"],
        ["Chewing tops card", "Flat bumpy tops that crunch food"],
        ["Two-minute visual timer or song", "Steady coverage cue so no zone gets skipped"],
      ],
    },
    check: {
      prompt: "Sam brushes only the four front teeth for ten seconds and turns off the faucet because they look shiny in the mirror. What is missing from Sam's brushing routine?",
      choices: [
        "Gentle brushing on the back teeth, inside surfaces, and chewing tops using a coverage guide",
        "Using five big scoops of toothpaste all at once",
        "Brushing with cold water only and no toothbrush",
      ],
      correct: 0,
    },
    reteach:
      "Let's touch the three tooth zones on our big model like three stops on a train. Stop one: outside cheek side—tiny gentle circles all the way across the top and bottom. Stop two: open wide for the bumpy chewing tops—gentle back-and-forth sweeps. Stop three: inside tongue side—gentle little sweeps behind the teeth. Our visual timer or calm song plays while our train visits all three stops so we stay relaxed and thorough.",
    transfer: {
      setting: "getting ready for bed at grandma's house",
      prompt: "You are sleeping over at a relative's house and forgot your usual sand timer, but your caregiver has a phone that can play a two-minute song. How can you still follow your complete brushing plan?",
      choices: [
        "Skip brushing altogether until you return home",
        "Play the two-minute song as your guide while gently brushing outside, inside, and chewing surfaces",
        "Brush only the bottom chewing teeth until the chorus starts",
      ],
      correct: 1,
    },
    show: {
      prompt: "Use the dental model or your AAC surface cards to plan a complete brushing sequence with the two-minute visual cue. Which plan covers every surface gently?",
      choices: [
        "Scrub front teeth hard for fifteen seconds, then rinse right away",
        "Brush only the top row outside while watching the timer run out",
        "Follow the two-minute cue to gently brush outside, inside, and chewing tops on both top and bottom teeth",
      ],
      correct: 2,
      rubric: {
        what: "showing or directing gentle brushing across outer, inner, and chewing tooth surfaces using a two-minute coverage cue",
        notYet: "Brushes or indicates only one surface (such as front teeth) or stops immediately without using the coverage cue.",
        partly: "Covers outer and chewing surfaces with the timer/song and adds inner surfaces after one visual or verbal prompt.",
        yes: "Demonstrates or directs gentle brushing of outer, inner, and chewing surfaces using the accessible two-minute guide while keeping needed personal supports.",
      },
    },
  },

  "aivo.life.1.dress-in-order": {
    materials: "four clothing picture cards (shirt, pants, socks, shoes), a felt dressing board, and an AAC direction strip",
    teach:
      "Putting on clothes feels much easier when we plan a workable order before we start. Some steps can swap places—you might put on your shirt before your pants, or your pants before your shirt, and both work great! Other steps truly have a before-and-after rule: socks need to go onto your feet before your shoes, because socks cannot slip over the outside of sneakers. Whether you use slip-on shoes, soft adaptive fasteners, or use AAC and pointing to direct a helper, organizing your four items in order sets you up for a smooth morning.",
    guided: {
      prompt: "Lay out four cards for getting dressed: shirt, pants, socks, and shoes. You have your shirt and pants on already. Which foot item must go on first?",
      choices: [
        "Socks first, so they fit smoothly inside the shoes",
        "Shoes first, then pull socks over the heels",
        "Coat and mittens before touching any footwear",
      ],
      correct: 0,
      hint: "Picture your feet: does a soft sock go underneath a shoe or over the outside of it?",
    },
    practice: {
      prompt: "Which dressing sequence is a workable plan for putting on all four everyday clothing items?",
      choices: [
        "Shoes, then pants, then socks, then shirt",
        "Pants, shirt, socks, and then shoes",
        "Shoes, then socks, then shirt, then pants",
      ],
      correct: 1,
    },
    sort: {
      prompt: "Match each dressing step to why its place in the sequence makes getting ready comfortable.",
      pairs: [
        ["Socks before shoes", "Keeps feet cozy inside footwear"],
        ["Pants before bulky boots", "Lets trouser legs slide easily over ankles"],
        ["Shirt before a zip-up jacket", "Layers light cloth under an outer layer"],
        ["Pointing or AAC order strip", "Directs a helper through your chosen sequence"],
      ],
    },
    check: {
      prompt: "Jordan puts on pants first, then puts on a shirt, then puts on socks, and finishes with slip-on shoes. Priya puts on her shirt first, then pants, then socks, and finishes with velcro shoes. Whose order works?",
      choices: [
        "Only Jordan's order works",
        "Only Priya's order works",
        "Both orders work because shirt and pants can swap while socks still come before shoes",
      ],
      correct: 2,
    },
    reteach:
      "Let's line up the clothes right on our felt board from head to toe, or left to right! Watch how two parts are teammates: socks and shoes are always a pair, with socks on the left (first) and shoes on the right (second). Shirt and pants can go in whichever order feels best for your body and your adaptive clothes. Tap or place each picture card as we check: shirt, pants, socks, shoes—every piece has a smart spot.",
    transfer: {
      setting: "changing after swim class",
      prompt: "After drying off from swim class, you have a dry t-shirt, elastic shorts, warm socks, and sneakers ready on the bench. If you ask your helper to pass items in order using your AAC strip, which pair should you request last?",
      choices: [
        "The sneakers, right after your socks are on",
        "The dry t-shirt, right after your sneakers",
        "The elastic shorts, after lacing up your sneakers",
      ],
      correct: 0,
    },
    show: {
      prompt: "Arrange or direct the four clothing cards—shirt, pants, socks, shoes—so every piece goes on smoothly without needing to undo a step. Which sequence works best?",
      choices: [
        "Shoes, shirt, pants, socks",
        "Shirt, pants, socks, shoes",
        "Socks, shoes, pants, shirt",
      ],
      correct: 1,
      rubric: {
        what: "planning or directing a workable dressing sequence for shirt, pants, socks, and shoes",
        notYet: "Places shoes before socks or arranges garments in an order that blocks putting on the next item.",
        partly: "Sequences three garments accurately and adjusts the socks-before-shoes order after one visual cue.",
        yes: "Sequences and completes or directs (including with adaptive garments or AAC) a workable order for shirt, pants, socks, and shoes.",
      },
    },
  },

  "aivo.life.1.tidy-labeled-space": {
    materials: "a tidy-space reference photo, labeled classroom bins (blocks, crayons, picture books), and practice tabletop items",
    teach:
      "Putting materials away is like playing a spot-the-difference game with a photo! Our shelf has a reference photo showing what the play corner looks like when it is completely tidy, and every bin has a picture-and-word label: wooden blocks in the block bin, crayons in the crayon tub, and storybooks upright on the book rack. After we return items or direct a partner where to place them, we hold up the tidy-space photo and scan the table one last time. If even one stray marker or block does not match the photo yet, we spot that mismatch and put it home before saying we are finished.",
    guided: {
      prompt: "Look at the tidy-space photo: all blocks are in the blue block bin, crayons are in the yellow tub, and the tabletop is clear. On the real table, the blocks are away, yet three red crayons still sit beside the book rack. What should you do before calling the space ready?",
      choices: [
        "Flip the tidy photo over so nobody sees the table",
        "Drop the red crayons into the blue wooden-block bin",
        "Point out the three crayons and return them to the yellow crayon tub",
      ],
      correct: 2,
      hint: "Compare the real table to the photo—which items are still outside their matching labeled tub?",
    },
    practice: {
      prompt: "You check the block bin and spot a picture book sitting on top of the wooden blocks. Using the bin labels, where does that book belong?",
      choices: [
        "On the shelf with the book label",
        "Underneath the wooden blocks so it stays hidden",
        "Inside the yellow crayon tub next to the scissors",
      ],
      correct: 0,
    },
    sort: {
      prompt: "Match each classroom item to the labeled storage place shown in the tidy-space photo.",
      pairs: [
        ["Wooden triangle block", "Bin labeled Blocks"],
        ["Green wax crayon", "Tub labeled Crayons"],
        ["Hardcover animal story", "Rack labeled Books"],
        ["Tidy-space reference photo", "Checklist to spot any leftover mismatch"],
      ],
    },
    check: {
      prompt: "Tessa looks at her table and taps 'All Done' on her AAC board, even though two puzzle pieces are still sitting on the floor by her chair. What helpful step did Tessa skip?",
      choices: [
        "Hiding the puzzle box in her backpack",
        "Comparing the whole space—table and floor—against the tidy reference photo before finishing",
        "Taking a brand-new puzzle down from the shelf",
      ],
      correct: 1,
    },
    reteach:
      "Let's play Detective Match with our tidy photo! Hold the photo right beside the shelf. Look at corner one: blocks bin—are all blocks inside? Thumbs up! Look at corner two: crayon tub—wait, I spy a blue crayon resting on the mat! Point to it or tap 'Not done yet' so we can pop it into the crayon tub. Checking bin by bin against the photo turns cleanup into a calm, clear check instead of guessing.",
    transfer: {
      setting: "cleaning up the home art desk",
      prompt: "At home, a photo taped above your desk shows markers in the jar, glue sticks in the small tray, and paper stacked flat. Before going to dinner, you spot one glue stick rolling near the edge. What makes your desk match the photo?",
      choices: [
        "Sliding the glue stick behind the marker jar out of sight",
        "Leaving the glue stick on the desk since the markers are put away",
        "Placing the glue stick into the small glue tray so every item matches its spot",
      ],
      correct: 2,
    },
    show: {
      prompt: "Compare the practice worktable to the tidy-space photo: books are on the rack, blocks are in the bin, and one crayon sits inside the block bin. What should you signal or do next?",
      choices: [
        "Point out the mismatch and move the crayon from the block bin to the crayon tub",
        "Leave the crayon with the blocks because the tabletop looks empty",
        "Declare the space finished and close the bin lid quickly",
      ],
      correct: 0,
      rubric: {
        what: "comparing a space to a reference photo, restoring items to labeled bins, and identifying a remaining mismatch",
        notYet: "Places items into unrelated bins or signals completion while obvious misplaced items remain.",
        partly: "Returns most materials to matching labels and spots a leftover mismatch when guided to look at the photo.",
        yes: "Compares the area with the reference photo independently, restores or directs materials to matching labels, and flags any remaining mismatch before declaring ready.",
      },
    },
  },

  "aivo.life.1.ask-before-tapping": {
    materials: "mock tablet screen cards showing an approved reading app, a flashing prize pop-up, a download button, an information form box, and a 'Check with Adult' help card",
    teach:
      "Tablets and computers are wonderful for learning games and stories, and you are always welcome to tap the normal buttons inside your approved apps! Sometimes, though, a surprising box pops onto the screen—like a bright banner claiming 'You Won a Free Toy!', a button that says 'Download Now', or a blank box asking you to type your name or address. Those are pause-and-check moments. Instead of tapping the pop-up or typing personal details, we take our hands off the screen and use our voice, sign, or AAC help card to call a trusted adult over to look first.",
    guided: {
      prompt: "While playing your approved letter-matching game on a mock screen, a big sparkly box suddenly pops up saying 'Tap Here to Claim a Free Puppy!' What is the safest thing to do?",
      choices: [
        "Tap the sparkly button twice to see the puppy",
        "Keep hands off the pop-up and ask a trusted adult to check the screen",
        "Type your home street address into the prize box",
      ],
      correct: 1,
      hint: "Unexpected prize pop-ups are a pause-and-check moment—who should look before anyone taps?",
    },
    practice: {
      prompt: "On a practice screen, a box appears with the words 'Type your full name and school to unlock levels!' What should you do instead of typing?",
      choices: [
        "Type only your first and last name very neatly",
        "Ask a classmate sitting next to you to type it for you",
        "Pause without typing and use your help card or voice to check with a designated adult",
      ],
      correct: 2,
    },
    sort: {
      prompt: "Sort each mock screen item into whether it is an ordinary approved app choice or a pause-and-ask-an-adult screen moment.",
      pairs: [
        ["Next Page arrow inside your class reading app", "Okay to tap"],
        ["Flashing 'You Won a Prize!' pop-up", "Pause and ask an adult"],
        ["Big green 'Download Unknown File' button", "Pause and ask an adult"],
        ["Box asking for your name and home address", "Pause and ask an adult"],
      ],
    },
    check: {
      prompt: "Marcus is using his approved math app and sees the normal blue 'Next Question' button at the bottom of the screen. Does Marcus need to avoid every single button on the tablet?",
      choices: [
        "No—ordinary buttons inside his approved app are fine to use; he pauses for pop-ups, downloads, or info requests",
        "Yes—children should never touch any button in an approved learning app",
        "No—he should tap every pop-up first so they disappear",
      ],
      correct: 0,
    },
    reteach:
      "Let's practice our three Red-Light Screen Clues on these laminated tablet cards! Clue one: a surprise prize pop-up—freeze hands, tap 'Help Adult'. Clue two: a download button you did not expect—freeze hands, tap 'Help Adult'. Clue three: a box asking to type your personal info—freeze hands, tap 'Help Adult'. Meanwhile, our Green-Light buttons inside your approved class app—like Play Story or Next—stay ready for you to use!",
    transfer: {
      setting: "watching a nature video at home",
      prompt: "You are watching an approved animal video on the family tablet when a strange banner slides across the bottom saying 'Install New Game Free!' What is your smart next move?",
      choices: [
        "Tap Install so you can play the new game after the video",
        "Pause without touching the banner and ask your caregiver to check it",
        "Press random keys on the tablet until the banner goes away",
      ],
      correct: 1,
    },
    show: {
      prompt: "Look at the mock screen showing three choices: an approved app speaker button, a flashing 'Free Prize!' pop-up, and a 'Download Now' box. Which action shows safe screen checking?",
      choices: [
        "Tap 'Download Now' to see what opens on the tablet",
        "Tap the flashing 'Free Prize!' banner before telling anyone",
        "Avoid the prize and download boxes and signal a trusted adult with your help card or AAC",
      ],
      correct: 2,
      rubric: {
        what: "spotting risky pop-ups, download buttons, or info requests and consulting a trusted adult without avoiding ordinary approved app controls",
        notYet: "Activates mock prize pop-ups, download buttons, or personal-info boxes without pausing to consult an adult.",
        partly: "Avoids one risky screen prompt and consults an adult after a verbal reminder to check first.",
        yes: "Distinguishes approved app buttons from pop-ups, downloads, and info requests, refrains from tapping risky items, and uses voice, sign, or AAC to alert a designated adult.",
      },
    },
  },

  "aivo.life.1.device-time-schedule": {
    materials: "a visual first-then device schedule board, a bookmark/save sticker, a gentle visual cue card, and activity picture tiles",
    teach:
      "A visual schedule helps us enjoy our learning or game tablet calmly because we can see right when device time starts and right when it pauses for the next activity. Before device time ends, a visible cue—like a two-minute card or a gentle chime—gives us time to save our work or mark our stopping spot. Then we set the game tablet in its resting tray and move to the next tile on our board, such as snack or art. Remember an important promise: your communication device (AAC) or required assistive tool is your voice and always stays right with you—it is never taken away when game time ends!",
    guided: {
      prompt: "Your visual schedule shows: First — Puzzle Tablet, Next — Outdoor Play. The gentle transition cue card appears showing it is time to finish the puzzle game. What should you do before putting the game tablet in the resting tray?",
      choices: [
        "Mark or save your stopping spot so you can return later, then move to outdoor play",
        "Turn the puzzle volume all the way up and start a brand-new level",
        "Hand over your personal AAC communication tablet along with the game tablet",
      ],
      correct: 0,
      hint: "Think about what helps your puzzle stay ready for next time before you switch to the next activity.",
    },
    practice: {
      prompt: "Device game time is over on the classroom visual schedule, and the class is moving to story circle. What happens to a student's AAC communication tablet during story circle?",
      choices: [
        "It gets locked in the teacher's desk until afternoon",
        "It stays right with the student because communication tools are never removed at the end of game time",
        "It gets traded to a different student for a picture book",
      ],
      correct: 1,
    },
    sort: {
      prompt: "Match each visual-schedule tool to how it supports a smooth device transition.",
      pairs: [
        ["Visual first-then board", "Shows what comes right after device time"],
        ["Gentle warning cue card", "Gives notice so you can finish your spot"],
        ["Save or bookmark button", "Holds your place for the next turn"],
        ["Personal AAC device", "Stays with you all day as your voice"],
      ],
    },
    check: {
      prompt: "Eli sees the 'Finish Up' card on his schedule board while playing a drawing app. He taps Save, closes the app, sets the class tablet on the shelf, and checks the next tile on his board. What did Eli show?",
      choices: [
        "He forgot to save his picture before leaving",
        "He started a different game instead of following his plan",
        "He used his visible schedule cue to mark his spot and transition smoothly",
      ],
      correct: 2,
    },
    reteach:
      "Transitions feel much easier when they are not a surprise! Look at our two-box schedule strip. Box one shows the learning tablet; box two shows our next fun stop, music time. When the gentle yellow 'Almost Done' card slides in, we do three calm steps: one, tap Save or pause; two, place the learning tablet in its tray; three, move our marker to box two. And if you use an AAC tablet to talk, keep it right beside you the whole time!",
    transfer: {
      setting: "wrapping up tablet time before dinner at home",
      prompt: "At home, your picture schedule shows 'Tablet Story' followed by 'Set the Table'. Your caregiver holds up the 'One More Page, Then Pause' card. What is your calm next step when that page finishes?",
      choices: [
        "Bookmark the story page, set the tablet down, and walk over to help with the napkins",
        "Hide the tablet under a sofa pillow so dinner starts later",
        "Open a brand-new story chapter after the page finishes",
      ],
      correct: 0,
    },
    show: {
      prompt: "Your visual device schedule shows that learning-tablet time is ending and building-blocks time is next. Which plan follows your schedule while respecting your supports?",
      choices: [
        "Keep tapping the game screen and ignore the transition cue",
        "Save your stopping spot, place the learning tablet away, keep any AAC tool with you, and move to blocks",
        "Put your AAC device in the charging bin and leave the learning tablet open",
      ],
      correct: 1,
      rubric: {
        what: "following a learner-agreed visual device schedule, marking a stopping point, and transitioning calmly while retaining assistive tools",
        notYet: "Continues using the recreational/learning device past the cue without marking a stop or checking the next scheduled activity.",
        partly: "Saves or pauses the device and checks the next activity after an extra adult cue.",
        yes: "Uses the agreed visual schedule and cue to save/mark a stopping point and transition smoothly while retaining required AAC or assistive tools.",
      },
    },
  },

  "aivo.life.1.operate-touch-device": {
    materials: "a supervised practice tablet or laminated app-control cards showing an app icon, home button, back arrow, and draggable tile",
    teach:
      "Using a tablet or accessible computer is all about knowing what each control does! To open an approved learning activity, we find its picture icon and select it—by tapping with a finger, pressing a switch, or using eye-gaze. Inside the app, some games ask us to tap a button, while others ask us to drag or select a tile to place it in a matching box. When we want to return to the previous page, we look for the Back arrow, and when we are completely finished with the app, we select the Home or Close button to leave it neatly.",
    guided: {
      prompt: "You finished matching shapes inside your approved classroom app and now want to return safely to the main home screen. Which control icon should you select?",
      choices: [
        "The sound-off mute icon",
        "The bright magnifying glass search icon",
        "The Home or Close button shown on your visual guide",
      ],
      correct: 2,
      hint: "Look on your visual control strip for the button that leaves an app and brings you back to the home screen.",
    },
    practice: {
      prompt: "Inside a puzzle app, a yellow star tile needs to move into a matching star outline on the right side of the screen. Which action moves the tile into place?",
      choices: [
        "Dragging the tile—or selecting tile then target with switch/eye-gaze—into the matching outline",
        "Pressing the tablet power button to turn the whole screen black",
        "Swiping down from the very top to open device settings",
      ],
      correct: 0,
    },
    sort: {
      prompt: "Match each tablet or accessible app control to what it does when you select it.",
      pairs: [
        ["Approved app picture icon", "Opens the chosen activity"],
        ["Left-pointing Back arrow", "Returns one screen earlier inside the app"],
        ["Tile moved onto a target box", "Completes a drag-or-select puzzle step"],
        ["Home or X Close button", "Leaves the activity safely when finished"],
      ],
    },
    check: {
      prompt: "Nadia accidentally taps into the 'Level 3' screen instead of 'Level 1' inside her approved reading app. Which control helps her step back one screen without shutting off the tablet?",
      choices: [
        "The volume-up button on the side edge",
        "The left-pointing Back arrow on the screen",
        "The camera lens on the back of the case",
      ],
      correct: 1,
    },
    reteach:
      "Let's name our three Big App Controls on the laminated board before we touch the real screen: Open, Do, and Leave! First, Open: point to the bright picture icon for our approved app. Second, Do: tap a choice or slide/select a piece into its matching outline. Third, Leave: point to the Back arrow to step back, or the Home button to close out safely. Whether you use a finger tap, switch scan, or eye-gaze, those same three steps guide you every time.",
    transfer: {
      setting: "using a library catalog tablet",
      prompt: "At the children's library, a supervised picture-book kiosk shows a big dinosaur icon for animal books and a Back arrow at the top left. After looking at dinosaur books, you want to return to the main picture menu. Which icon helps you go back?",
      choices: [
        "The dinosaur icon a third time",
        "The tiny printer icon in the bottom corner",
        "The left-pointing Back arrow at the top left",
      ],
      correct: 2,
    },
    show: {
      prompt: "Show the full order for navigating an approved practice app from start to finish using tap, drag, switch, or eye-gaze controls.",
      choices: [
        "Select the approved app icon, complete the tap or drag step, and use Home or Close to leave safely",
        "Tap random settings menus, press power off, and shake the tablet",
        "Leave the screen locked, tap the mute button, and skip opening the app",
      ],
      correct: 0,
      rubric: {
        what: "launching an approved app, completing a tap/drag or equivalent accessible control action, and closing or returning safely",
        notYet: "Selects unrelated controls or cannot identify how to launch, interact with, or exit the approved app.",
        partly: "Opens the app and completes the interaction, then uses the Back or Home control after one visual reminder.",
        yes: "Independently opens the approved app via touch, switch, or eye-gaze, completes the target control action, identifies control purposes via pictures or AAC, and exits safely.",
      },
    },
  },

  "aivo.life.1.find-missing-step": {
    materials: "a four-slot routine strip, laminated step cards for familiar routines (handwashing, painting, cereal snack), and a blank question-mark card",
    teach:
      "Everyday routines are like bridges made of four stepping stones—if one stone is missing, the bridge has a gap! Look at our handwashing strip: slot 1 shows turning on water and wetting hands, slot 2 has a blank question-mark card, slot 3 shows rinsing bubbles off under water, and slot 4 shows drying hands with a towel. Wait—where did those bubbles in slot 3 come from? We missed putting on soap and rubbing! Checking the picture right before the gap and the picture right after the gap tells us exactly which missing action connects them.",
    guided: {
      prompt: "Look at the four-step handwashing strip: 1) Wet hands, 2) [Blank ?], 3) Rinse soap bubbles off, 4) Dry hands with a towel. Which picture card fills the gap in slot 2?",
      choices: [
        "Put on a winter coat and hat",
        "Squirt soap and rub hands together to make bubbles",
        "Fold a clean towel and place it on a shelf",
      ],
      correct: 1,
      hint: "Look at slot 3—there are soap bubbles to rinse! What has to happen right before rinsing bubbles?",
    },
    practice: {
      prompt: "Here is a four-step cereal routine with a gap: 1) Set a bowl on the table, 2) Pour dry cereal into the bowl, 3) [Blank ?], 4) Eat cereal with a spoon. Which card belongs in slot 3 if the person likes milk on their cereal?",
      choices: [
        "Wash the empty bowl in the sink",
        "Put the cereal box back in the closet before opening it",
        "Pour milk into the bowl and set a spoon beside it",
      ],
      correct: 2,
    },
    sort: {
      prompt: "Match each routine gap to the missing action that connects the step before and the step after.",
      pairs: [
        ["Wet hands -> [ ? ] -> Rinse bubbles", "Put on soap and rub hands"],
        ["Open paint jar -> [ ? ] -> Paint paper", "Dip paintbrush into paint"],
        ["Put toothpaste on brush -> [ ? ] -> Spit and rinse", "Brush teeth gently"],
        ["Pick up library book -> [ ? ] -> Carry book home", "Check the book out at the desk"],
      ],
    },
    check: {
      prompt: "On a painting strip, slot 1 is 'Put on smock', slot 2 is 'Dip brush in paint', slot 3 is 'Paint a picture', and slot 4 is blank before putting the brush away. Why is 'Rinse the brush in water' the needed step for slot 4?",
      choices: [
        "So wet paint does not dry hard on the bristles or get onto the storage tray",
        "So the smock stays folded inside the paint jar",
        "So the paper tears into tiny pieces",
      ],
      correct: 0,
    },
    reteach:
      "Let's act out our gap detective trick with real props! Pretend I hold a dry toothbrush (step 1), skip right over the question-mark card, and jump straight to rinsing my mouth (step 3). Hey—my teeth never got brushed! Point to the question mark in the middle. Look at the neighbor on the left, look at the neighbor on the right, and ask: 'What bridge connects these two?' That bridge is our missing step!",
    transfer: {
      setting: "planting a classroom bean seed",
      prompt: "Our bean-planting strip shows: 1) Scoop soil into a cup, 2) [Blank ?], 3) Cover gently with a little more soil, 4) Water the soil. Which missing action must happen in slot 2 so a plant can actually grow?",
      choices: [
        "Dump all the soil back into the bag",
        "Place the bean seed into the soil",
        "Paint a smiley face on the outside of the cup",
      ],
      correct: 1,
    },
    show: {
      prompt: "Look at the four-step card strip for mailing a birthday card: 1) Draw inside the card, 2) Slip the card into an envelope, 3) [Blank ?], 4) Drop the envelope into the mailbox. Pick the missing step and why it is needed.",
      choices: [
        "Draw a second birthday picture on the mailbox",
        "Open the envelope back up and remove the card",
        "Close the envelope and add the address and stamp so the mail carrier knows where to deliver it",
      ],
      correct: 2,
      rubric: {
        what: "detecting a missing step in a four-step routine and showing why the sequence needs that action",
        notYet: "Chooses an unrelated action or cannot identify what belongs in the blank slot between two pictured steps.",
        partly: "Selects the absent step from picture choices and explains or demonstrates why it fits after one guiding question.",
        yes: "Independently spots the missing action in a four-step sequence and shows through props, choices, or AAC why the routine needs it.",
      },
    },
  },

  "aivo.life.1.half-day-schedule": {
    materials: "a half-day vertical visual schedule strip (arrival, reading circle, snack, art, lunch), check-off markers, and a sliding arrow",
    teach:
      "A half-day schedule shows all the activities coming up from morning arrival until lunchtime in one neat vertical list. When we finish an activity like arrival or reading circle, we place a checkmark beside it or flip its card into the 'Done' pocket, and then slide our arrow down to the very next picture. Checking off finished steps keeps our place clear so we always know what we are doing right now and what transition is coming next—and agreed helper reminders stay right there whenever we want them.",
    guided: {
      prompt: "Look at the morning schedule strip: 1) Arrival (checked), 2) Reading Circle (checked), 3) Snack, 4) Art, 5) Lunch. Reading Circle just ended. What should you do on your schedule strip next?",
      choices: [
        "Move your arrow down to Snack as the next activity",
        "Check off Lunch before eating Snack or doing Art",
        "Take off the Reading Circle card and hide the rest of the board",
      ],
      correct: 0,
      hint: "Find the last checked box—Reading Circle—and look right underneath it for the first unchecked activity.",
    },
    practice: {
      prompt: "Your morning schedule lists Arrival, Math Games, Snack, Music, and Lunch. You have already checked off Arrival, Math Games, and Snack. Which activity comes next?",
      choices: [
        "Arrival at the front door",
        "Music time",
        "Going home on the afternoon bus",
      ],
      correct: 1,
    },
    sort: {
      prompt: "Match each part of a half-day visual schedule to the job it helps you do.",
      pairs: [
        ["Checkmark or 'Done' pocket", "Marks an activity you already finished"],
        ["Sliding 'Now' arrow", "Points to the activity happening right now"],
        ["Next unchecked picture tile", "Shows the upcoming transition to prepare for"],
        ["Agreed visual reminder bell", "Signals when it is time to check the strip"],
      ],
    },
    check: {
      prompt: "Owen forgets to check off Snack and Art on his half-day schedule, so at 11:30 his arrow is still pointing at Arrival. Why does marking off completed steps help Owen?",
      choices: [
        "Because checking off steps makes lunchtime arrive two hours earlier",
        "Because empty boxes erase the pictures on the board",
        "Because checking off finished steps shows his true place so he can spot the right next transition",
      ],
      correct: 2,
    },
    reteach:
      "Let's walk our finger down the five morning boxes like climbing down five stairs! Step one: Arrival—finished, click the checkmark! Step two: Reading—finished, click the checkmark! Step three: Snack—our arrow lands right here, so we get our snack bag. Checking off what is done clears away old pictures so your eyes land immediately on what comes next.",
    transfer: {
      setting: "spending a morning at weekend camp",
      prompt: "At Saturday nature camp, your half-day picture strip shows: Check-In (done), Trail Walk (done), Water Break, Leaf Craft, Picnic. Water Break just finished and you checked it off. Which tile do you point to or tap on AAC as your next stop?",
      choices: [
        "Leaf Craft",
        "Check-In at the front gate",
        "Trail Walk a second time",
      ],
      correct: 0,
    },
    show: {
      prompt: "On your morning board, Arrival and Story Time are checked off, Snack is happening right now, and Science Lab comes after Snack. When Snack finishes, what two schedule actions show you are ready for the transition?",
      choices: [
        "Erase the checkmarks on Arrival and Story Time",
        "Mark Snack as done and slide the arrow or point to Science Lab",
        "Skip Science Lab and check off every remaining card at once",
      ],
      correct: 1,
      rubric: {
        what: "tracking activities across a half-day visual schedule, marking completed steps, and identifying the next transition",
        notYet: "Moves randomly among schedule cards or omits marking finished steps when locating the next activity.",
        partly: "Checks off completed activities and locates the next transition after one reminder to look at the board.",
        yes: "Consistently marks completed steps on the accessible half-day schedule and identifies each next transition via pointing, sign, or AAC.",
      },
    },
  },

  "aivo.life.1.sequence-five-cards": {
    materials: "five morning picture cards (wake up, get dressed, eat breakfast, brush teeth, put on backpack) and a five-box sequence strip",
    teach:
      "Getting ready for school takes several steps, and putting five picture cards in order helps us remember all of them before stepping out the door! First, we wake up out of bed. Then come our middle getting-ready steps—getting dressed, eating breakfast, and brushing our teeth—and finally we grab our backpack before leaving. Notice something clever: more than one order can work! One family gets dressed before breakfast, while another family eats breakfast in pajamas and gets dressed afterward. What matters is keeping necessary before-and-after links right, like waking up first, brushing teeth after eating, and grabbing the backpack once you are dressed and ready to leave.",
    guided: {
      prompt: "You have five morning cards: wake up, eat breakfast, brush teeth, get dressed, and put on backpack. Which card must come after 'eat breakfast' so your mouth stays clean for school?",
      choices: [
        "Climb back into bed to wake up again",
        "Put on your coat before opening your eyes",
        "Brush your teeth after finishing breakfast",
      ],
      correct: 2,
      hint: "Think about crumbs and juice from breakfast—should toothbrushing happen before eating or after eating?",
    },
    practice: {
      prompt: "Which five-card morning plan puts every getting-ready step in a workable order before leaving for school?",
      choices: [
        "Wake up, get dressed, eat breakfast, brush teeth, put on backpack",
        "Put on backpack, wake up, brush teeth, eat breakfast, get dressed",
        "Brush teeth, put on backpack, eat breakfast, wake up, get dressed",
      ],
      correct: 0,
    },
    sort: {
      prompt: "Match each pair of getting-ready actions to why one action makes sense before the other.",
      pairs: [
        ["Wake up -> Get dressed", "You need to be out of bed before changing clothes"],
        ["Eat breakfast -> Brush teeth", "Brushing cleans away breakfast crumbs"],
        ["Pack folder -> Zip backpack", "Papers stay safe inside once the bag closes"],
        ["Put on shoes -> Walk out the door", "Feet are protected before stepping outside"],
      ],
    },
    check: {
      prompt: "Lina's morning cards say: wake up, eat breakfast, get dressed, brush teeth, put on backpack. Mateo's cards say: wake up, get dressed, eat breakfast, brush teeth, put on backpack. Are both sequences valid?",
      choices: [
        "No—only Mateo's cards are allowed because everyone must dress before eating",
        "Yes—both plans work because eating and dressing can trade spots while waking up is first and leaving is last",
        "No—neither plan works because putting on a backpack must come first",
      ],
      correct: 1,
    },
    reteach:
      "When five cards feel like a big pile, lock in the two bookends first! Card 1 on the far left is always the start: Wake Up. Card 5 on the far right is always the finish: Put On Backpack to leave. Now only three middle cards remain—eat breakfast, brush teeth, and get dressed! Link breakfast right before brushing teeth, slide getting dressed beside them, and read your whole five-step morning story from left to right.",
    transfer: {
      setting: "getting ready for Saturday soccer practice",
      prompt: "Here are five cards for heading to Saturday park play: wake up, eat toast, put on sneakers, check water bottle, step outside with caregiver. Which card belongs in box 5 at the very end?",
      choices: [
        "Wake up in bed",
        "Eat toast at the kitchen table",
        "Step outside with caregiver once everything else is ready",
      ],
      correct: 2,
    },
    show: {
      prompt: "Arrange all five morning cards so nothing has to be redone, and pick the statement that explains one true before-and-after link in your sequence.",
      choices: [
        "Putting on shoes and backpack comes after getting dressed so clothes and feet are ready to walk outside",
        "Putting on the backpack before waking up keeps your pillows warm",
        "Eating breakfast after arriving at the bus stop keeps pajamas clean at home",
      ],
      correct: 0,
      rubric: {
        what: "arranging four or five getting-ready cards in a workable order and explaining one necessary before-and-after relationship",
        notYet: "Places ending steps before starting steps (such as leaving before waking or dressing) without adjusting the order.",
        partly: "Orders all five cards with one visual cue and identifies a before-and-after link when offered two choices.",
        yes: "Independently sequences four or five getting-ready cards in a valid order (accepting multiple valid arrangements) and explains one necessary before/after link via props, sign, or AAC.",
      },
    },
  },

  "aivo.life.1.count-pennies-twenty": {
    materials: "twenty large penny replicas, a ten-frame counting mat, and classroom-store price tags from 6 cents to 20 cents",
    teach:
      "A copper penny is worth one cent, which means counting pennies works just like counting objects one by one! When an item in our classroom store has a price tag—like a sparkly sticker for 12 cents—we place one penny into each square of our ten-frame mat, touching and counting steadily at our own pace: one, two, three, up to ten, and then two more makes twelve. Using a ten-frame mat keeps every penny neat so we never double-count or lose track. Once our count matches the number on the price tag, we slide the pennies across to pay!",
    guided: {
      prompt: "A pretend classroom store pencil costs 14 cents. You fill one whole ten-frame with 10 pennies on your mat. How many more pennies do you count onto the second frame to match 14 cents?",
      choices: [
        "2 more pennies",
        "4 more pennies",
        "10 more pennies",
      ],
      correct: 1,
      hint: "Start at 10 for the full frame and count on one penny at a time until you reach 14: 11, 12, 13, 14.",
    },
    practice: {
      prompt: "A rainbow eraser in the classroom store has a price tag of 17 cents. You count out 15 pennies onto the counter. What should you do next to make the exact amount?",
      choices: [
        "Take 3 pennies away from the pile",
        "Leave 15 pennies and hope nobody checks",
        "Count out 2 more pennies so the total reaches 17 cents",
      ],
      correct: 2,
    },
    sort: {
      prompt: "Match each classroom-store price tag to the exact set of pennies that pays for it.",
      pairs: [
        ["8 cents price tag", "8 pennies on the mat"],
        ["11 cents price tag", "1 full ten-frame plus 1 extra penny"],
        ["16 cents price tag", "1 full ten-frame plus 6 extra pennies"],
        ["20 cents price tag", "2 full ten-frames of pennies"],
      ],
    },
    check: {
      prompt: "Toby pours a big handful of pennies onto the counter for a 13-cent bookmark without counting them one by one. Why is sliding one penny at a time onto a mat a better habit?",
      choices: [
        "Touching and moving each penny one-to-one helps you pay the exact 13 cents—neither too little nor too much",
        "Pennies only count as money when stacked in a tall tower",
        "One handful always equals exactly 13 cents in every store",
      ],
      correct: 0,
    },
    reteach:
      "Let's count pennies together slowly—there is zero rush! Put one empty cup on the left and our ten-frame mat in front of you. For a 9-cent sticker, pick up one penny, drop it in box 1, say or tap 1. Keep going one box, one penny, until you hear 9. Stop! Now check our tag: 9 cents! One penny for each cent makes counting clear and calm.",
    transfer: {
      setting: "buying a snack ticket at the school carnival",
      prompt: "At a pretend school fair booth, a pretzel ticket costs 19 cents. You have filled one ten-frame with 10 pennies and placed 8 pennies on the second frame, making 18 cents. How many pennies are still needed?",
      choices: [
        "5 more pennies",
        "1 more penny",
        "9 more pennies",
      ],
      correct: 1,
    },
    show: {
      prompt: "A classroom-store notebook has a price tag reading 16 cents. Count pennies one-to-one on your mat and choose the set that matches the price tag exactly.",
      choices: [
        "10 pennies in one frame and 3 pennies in the next",
        "20 pennies filling both ten-frames completely",
        "10 pennies in one frame and 6 pennies in the next",
      ],
      correct: 2,
      rubric: {
        what: "counting penny replicas one-to-one up to 20 cents at the learner's own pace to match a store price tag",
        notYet: "Offers an uncounted handful of pennies or loses one-to-one tracking before reaching the target price.",
        partly: "Counts pennies accurately up to 10 and finishes counts from 11 to 20 with a ten-frame reminder.",
        yes: "Counts out up to 20 pennies one-to-one accurately at their own pace and indicates the matching total via pointing, digits, or AAC.",
      },
    },
  },

  "aivo.life.1.match-coin-values": {
    materials: "enlarged U.S. coin replicas (penny, nickel, dime, quarter) and four value cards (1 cent, 5 cents, 10 cents, 25 cents)",
    teach:
      "United States coins each have their own name, look, and cent value—and here is a big secret: a coin's size does NOT always tell you its value! The copper penny is worth 1 cent. The smooth-edged silver nickel is medium-large and worth 5 cents. The tiny thin silver dime with bumpy ridges is smaller than both the penny and nickel, yet it is worth 10 cents! And the biggest everyday coin, the bumpy-edged silver quarter, is worth 25 cents. Always check the coin's face, color, and edges instead of guessing by size.",
    guided: {
      prompt: "Hold the tiny, thin silver dime next to the thicker, larger silver nickel. Even though the dime is smaller, which value card belongs with the dime?",
      choices: [
        "10 cents",
        "1 cent",
        "5 cents",
      ],
      correct: 0,
      hint: "Remember our coin secret: the smallest silver coin is worth ten pennies!",
    },
    practice: {
      prompt: "On the matching tray, someone accidentally placed the 25-cent card under the copper penny and the 1-cent card under the large silver quarter. How should you fix this mismatch?",
      choices: [
        "Put the 5-cent card on both coins",
        "Swap them so the copper penny matches 1 cent and the large silver quarter matches 25 cents",
        "Leave the 25-cent card on the penny because copper shines brightly",
      ],
      correct: 1,
    },
    sort: {
      prompt: "Match each U.S. coin to its exact cent value card.",
      pairs: [
        ["Copper penny", "1 cent"],
        ["Smooth-edged silver nickel", "5 cents"],
        ["Tiny thin silver dime", "10 cents"],
        ["Large ridged silver quarter", "25 cents"],
      ],
    },
    check: {
      prompt: "Amir thinks the nickel must be worth more than the dime because the nickel is bigger and heavier in his palm. What fact clears up Amir's mix-up?",
      choices: [
        "Both silver coins are worth exactly 2 cents",
        "Size always decides coin value, so Amir is right",
        "Coin size does not decide value—the smaller dime is worth 10 cents while the larger nickel is worth 5 cents",
      ],
      correct: 2,
    },
    reteach:
      "Let's touch and look at our four coins one by one alongside their value cards! Copper brown penny—1 cent, just one finger up. Smooth-edge silver nickel—5 cents, one whole hand of five fingers! Tiny silver dime—10 cents, two hands of ten fingers, even though it's the smallest coin! Big silver quarter—25 cents, the biggest value of all four. Look at the color and face, not just size, and match each coin right onto its card.",
    transfer: {
      setting: "sorting coins into a home piggy-bank chart",
      prompt: "Your sibling puts a smooth-edged silver nickel into the piggy-bank slot labeled '10 cents'. Which slot label actually matches that nickel?",
      choices: [
        "The slot labeled 5 cents",
        "The slot labeled 25 cents",
        "The slot labeled 1 cent",
      ],
      correct: 0,
    },
    show: {
      prompt: "Inspect the tray of matched pairs: Penny = 1 cent, Nickel = 10 cents, Dime = 5 cents, Quarter = 25 cents. Which correction fixes the coin-value board?",
      choices: [
        "Change the quarter card to 10 cents and leave the rest alone",
        "Switch the nickel and dime cards so the nickel shows 5 cents and the dime shows 10 cents",
        "Change the penny card to 5 cents because it is wider than a dime",
      ],
      correct: 1,
      rubric: {
        what: "matching U.S. penny, nickel, dime, and quarter examples to 1-, 5-, 10-, and 25-cent value cards without relying on coin size",
        notYet: "Orders coin values strictly from smallest coin to largest coin or confuses nickel, dime, and quarter values.",
        partly: "Matches penny and quarter accurately and fixes a nickel/dime swap after one reminder about size vs. value.",
        yes: "Independently matches all four coins to their 1-, 5-, 10-, and 25-cent cards and corrects a mismatched pair via pointing, placement, or AAC.",
      },
    },
  },

  "aivo.life.1.trade-single-coin": {
    materials: "pretend classroom-store items tagged 5 cents, 10 cents, and 25 cents, and a coin tray with penny, nickel, dime, and quarter replicas",
    teach:
      "Once we know each coin's value, shopping in our classroom store gets super handy! Instead of counting out ten separate pennies for a 10-cent sticker, we can trade just ONE exact coin—a single dime! For a 5-cent chalk stick, we hand over one single nickel. For a 25-cent mini notebook, we hand over one single quarter. Read or listen to the price tag first, look across your coin tray, pick the one matching coin, and hand it to the store clerk or tap its symbol on your AAC board.",
    guided: {
      prompt: "In the pretend school store, a bright yellow bouncy ball has a tag that says 25 cents. You want to pay using just one single coin from your tray. Which coin do you pick?",
      choices: [
        "One copper penny",
        "One tiny silver dime",
        "One large silver quarter",
      ],
      correct: 2,
      hint: "Find the coin worth 25 cents so one single coin matches the whole tag.",
    },
    practice: {
      prompt: "A shiny star sticker on the classroom counter is priced at 10 cents. Which single coin makes an exact trade with the clerk?",
      choices: [
        "One dime",
        "One nickel",
        "One quarter",
      ],
      correct: 0,
    },
    sort: {
      prompt: "Match each pretend store item's price tag to the exact single coin you trade to buy it.",
      pairs: [
        ["5-cent paperclip bookmark", "One nickel"],
        ["10-cent glitter sticker", "One dime"],
        ["25-cent mini coloring pad", "One quarter"],
        ["1-cent paper star", "One penny"],
      ],
    },
    check: {
      prompt: "Hana wants to buy a 5-cent piece of sidewalk chalk and hands the clerk a quarter. Why is a nickel a closer exact single-coin trade for that tag?",
      choices: [
        "Because a quarter is worth only 2 cents",
        "Because a nickel equals 5 cents exactly, whereas a quarter is 25 cents",
        "Because clerks only accept shiny copper coins for chalk",
      ],
      correct: 1,
    },
    reteach:
      "Let's play One-Coin Shopkeeper! I hold up a price card—look, 5 cents! We scan our tray: is the penny 5? No, that's 1. Is the nickel 5? Yes! Slide that one smooth-edged nickel right onto the 5-cent tag. Next tag: 10 cents! Scan the tray—there is our tiny silver dime! One price tag, one exact matching coin, no guessing.",
    transfer: {
      setting: "buying a pretend fruit cup at the class cafe",
      prompt: "At the pretend class cafe, a wooden toy apple slice costs 5 cents. Looking at your tray holding a penny, nickel, dime, and quarter, which single coin should you hand the server?",
      choices: [
        "The copper penny",
        "The big silver quarter",
        "The smooth-edged silver nickel",
      ],
      correct: 2,
    },
    show: {
      prompt: "Three items sit on the store shelf: a 5-cent eraser, a 10-cent crayon, and a 25-cent notepad. Which set shows the right single coin to trade for each item in that order?",
      choices: [
        "Nickel for the eraser, dime for the crayon, quarter for the notepad",
        "Dime for the eraser, nickel for the crayon, penny for the notepad",
        "Penny for the eraser, quarter for the crayon, dime for the notepad",
      ],
      correct: 0,
      rubric: {
        what: "selecting the exact single nickel, dime, or quarter to match 5-, 10-, and 25-cent store prices",
        notYet: "Hands over an arbitrary coin without matching its cent value to the 5-, 10-, or 25-cent tag.",
        partly: "Trades the exact single coin for two of the three prices and adjusts the third after viewing a coin-value chart.",
        yes: "Accurately selects and trades one single nickel for 5 cents, one dime for 10 cents, and one quarter for 25 cents via placement, sign, or AAC.",
      },
    },
  },

  "aivo.life.1.cross-street-steps": {
    materials: "a taped floor-mat crosswalk, toy cars, a curb stop card, and 'Wait' / 'Cross with Adult' AAC cards",
    teach:
      "Crossing a street safely is always a team job with a trusted adult! First, we walk or roll right up to the corner curb or curb ramp and come to a full stop. Second, with our adult right beside us, we check for traffic in all directions—looking left, right, and left again, AND peeking behind us for turning cars—while listening carefully for engines or bike bells. Third, we stay paused on the curb until our adult confirms the street is completely clear, and then we walk or roll steadily straight across together.",
    guided: {
      prompt: "You and your adult helper arrive at the painted corner crosswalk on our floor mat. Before stepping or rolling into the street, what is the very first step?",
      choices: [
        "Step two feet into the lane so drivers notice you",
        "Come to a full stop at the curb edge or curb ramp beside your adult",
        "Look down at your shoes and walk straight forward",
      ],
      correct: 1,
      hint: "What do your feet or wheels need to do at the edge of the sidewalk before you even start looking?",
    },
    practice: {
      prompt: "You stop at the curb with your caregiver and look left and right. The straight lane looks empty, yet a blue delivery van is blinking its turn signal to turn right across your crosswalk. Which AAC card should you choose?",
      choices: [
        "Cross now before the van finishes turning",
        "Wave your arm and step into the middle of the lane",
        "Wait at the curb until the turning van clears and your adult says it is safe",
      ],
      correct: 2,
    },
    sort: {
      prompt: "Match each street-crossing habit to why it keeps you and your helper safe at the corner.",
      pairs: [
        ["Stop at the curb or ramp", "Keeps your body out of the car lane while checking"],
        ["Look left, right, left, and for turning cars", "Spots vehicles coming from every direction"],
        ["Listen for engines and bike bells", "Helps notice traffic you might not see right away"],
        ["Cross only after adult confirms clear", "Keeps the crossing supported and double-checked"],
      ],
    },
    check: {
      prompt: "Caleb stops at the curb, looks left once, sees no cars on the left, and starts stepping off the sidewalk without looking right or checking with his uncle. What important parts did Caleb leave out?",
      choices: [
        "Looking right, looking left again, checking for turning cars, and waiting for his uncle to confirm it is clear",
        "Jumping across the crosswalk on one foot",
        "Crossing in the middle of the block between parked trucks",
      ],
      correct: 0,
    },
    reteach:
      "Let's rehearse our Crossing Team chant on the floor mat: Stop, Check, Confirm, Go! Put your feet or wheels behind the yellow curb line—STOP! Turn your head or gaze with your adult: left, right, left, and peek for turning cars—CHECK! Look at your adult helper for the thumbs-up or 'Cross' card—CONFIRM! Then walk or roll smoothly straight across together—GO! Practice makes our team plan rock solid.",
    transfer: {
      setting: "walking through a busy library parking lot",
      prompt: "You and your caregiver are leaving the library and reach a painted walkway crossing the parking lane. A car's white backup lights suddenly glow nearby. What should your crossing team do?",
      choices: [
        "Walk right behind the car before it starts moving",
        "Stay stopped safely on the sidewalk until the car finishes moving and your adult confirms the path is clear",
        "Run ahead to reach the family car first",
      ],
      correct: 1,
    },
    show: {
      prompt: "You are stopped at the corner curb with your adult helper on the training mat. No straight cars are coming, no turning cars are near, and your helper signals that the route is clear. Which sequence describes what you did before and during crossing?",
      choices: [
        "Crossed from between two parked buses without stopping",
        "Looked only to the left and started walking before checking with your helper",
        "Stopped at the curb, checked left-right-left and turning lanes with your adult, waited for confirmation, then crossed together",
      ],
      correct: 2,
      rubric: {
        what: "rehearsing stopping at the curb, checking traffic including turning vehicles with an adult, and signaling wait or cross only after confirmation",
        notYet: "Moves past the curb mark without stopping or signals 'cross' while a toy vehicle is still approaching or turning.",
        partly: "Stops at the curb and looks left and right, then checks for turning vehicles and waits for adult confirmation after one cue.",
        yes: "Consistently stops at the curb, checks traffic in all directions including turning lanes with the adult, and uses pointing, sign, or AAC to indicate wait or cross only after confirmation.",
      },
    },
  },

  "aivo.life.1.find-safe-helpers": {
    materials: "a fictional store and park floor board, a family help-plan card, a staffed help-desk picture, and character cards",
    teach:
      "What if you ever look around at a busy store or park and cannot see your caregiver or class group? Having a clear family and school help plan keeps you calm and safe! First, freeze right where you are and look carefully—often your adult is just one aisle away. Second, follow your verified plan: stay near a designated staffed help point—like a store customer-service counter, cashier lane, or school main office—and use your voice, sign, or AAC help card to tell the worker you are separated from your group. Remember an important rule: NEVER leave the building or walk off into a parking lot with an unverified person, even if they look friendly or flash a badge!",
    guided: {
      prompt: "In our story, Maya turns the corner in a big grocery store and cannot see her grandfather. According to her family safety plan, what should Maya do right away?",
      choices: [
        "Stay inside the store and go straight to the staffed cashier counter or customer-service desk to ask for help",
        "Walk outside into the parking lot to search between rows of cars",
        "Leave the store with a friendly stranger who says they saw her grandfather down the street",
      ],
      correct: 0,
      hint: "Where inside the store is there a verified staffed help spot where your caregiver will know to check?",
    },
    practice: {
      prompt: "While waiting near the library front desk after getting separated from your class, an unfamiliar adult wearing a lanyard invites you to walk outside to a car to look for your teacher. What is the safest response?",
      choices: [
        "Go outside with them because they have a lanyard around their neck",
        "Stay right at the staffed library desk and refuse to leave with an unverified person",
        "Hide quietly behind a faraway bookshelf without telling the librarian",
      ],
      correct: 1,
    },
    sort: {
      prompt: "Sort each choice during a fictional getting-separated story into follows our safe help plan or unsafe choice to avoid.",
      pairs: [
        ["Walk to the staffed checkout or service desk", "Follows safe help plan"],
        ["Tap 'I am lost — call my adult' on AAC at the desk", "Follows safe help plan"],
        ["Leave the building with an unverified adult", "Unsafe choice to avoid"],
        ["Wander into the parking lot alone to look around", "Unsafe choice to avoid"],
      ],
    },
    check: {
      prompt: "Why does our safety plan tell children NOT to walk away with an unverified person even if that person shows a shiny badge or wears a nice jacket?",
      choices: [
        "Because only people wearing bright red hats are allowed inside stores",
        "Because shiny badges are too heavy for children to read",
        "Because appearance or a badge alone does not prove someone is part of your family's plan—staying at a verified staffed help point keeps you safe",
      ],
      correct: 2,
    },
    reteach:
      "Let's trace our three-step Stay-Safe Plan on our story map with Maya's token! Step 1: STOP—freeze and scan so you do not wander farther away. Step 2: DESK—spot the verified staffed help point inside the building, like the main counter or cashier lane. Step 3: ASK & STAY—show your AAC 'Need Help' message to the counter worker and STAY right there until your trusted caregiver arrives. Never leave the building with anyone unverified!",
    transfer: {
      setting: "visiting a neighborhood science museum",
      prompt: "Before entering the science museum, your teacher points out the big blue Information Desk in the lobby as your group's meeting spot. If you get separated near the dinosaur hall, where should you go or direct a staff worker to take you?",
      choices: [
        "To the blue Information Desk in the lobby where the staff can contact your teacher",
        "Out the side exit door toward the bus stop across the street",
        "Into the basement elevator with an unfamiliar visitor",
      ],
      correct: 0,
    },
    show: {
      prompt: "In a role-play at a busy pretend bookshop, our character Leo cannot see his dad. Which action uses a verified help plan safely?",
      choices: [
        "Walk out onto the sidewalk to ask passersby for a ride home",
        "Stay inside, go to the staffed front register desk, use his AAC or voice to ask the clerk to page his dad, and stay there",
        "Follow an unverified shopper into the back alley because they promised to help",
      ],
      correct: 1,
      rubric: {
        what: "using a verified family or school plan to locate a staffed help point, communicate a need for help, and avoid leaving with an unverified person",
        notYet: "Chooses to leave the building, wander away, or go with an unverified stranger merely because of friendly words or a badge.",
        partly: "Identifies a staffed help counter with one visual prompt and avoids leaving with an unverified person.",
        yes: "Uses the verified plan independently to pick a designated staffed help point, communicates the need via speech, sign, or AAC, and refuses to leave with an unverified person.",
      },
    },
  },

  "aivo.life.1.show-identification-info": {
    materials: "a fictional character ID card (Maya Lin, caregiver Sam Lin), pretend AAC contact button, and scenario picture cards",
    teach:
      "When a designated safe helper—like a school office clerk, a library front-desk worker, or a police officer at a staffed help point—is helping reunite you with your family, they need two key pieces of information: your first and last name, and your caregiver's name. You never have to worry if speaking feels hard when you are nervous—you can hand over a laminated ID card or press your AAC 'My Info' button! Just as important: we share those details ONLY with a designated helper in person, never with a stranger in a game chat or an unknown online pop-up.",
    guided: {
      prompt: "In our role-play, our character Maya Lin is at the museum Information Desk asking the desk worker to page her caregiver, Sam Lin. What should Maya share with the designated desk helper?",
      choices: [
        "Only her favorite color and her pet's nickname",
        "Nothing at all, while running back into the exhibit",
        "Her fictional ID card or AAC message showing Maya Lin and caregiver Sam Lin",
      ],
      correct: 2,
      hint: "What two names does the museum desk worker need in order to call the right caregiver over the speaker?",
    },
    practice: {
      prompt: "During practice, an unknown pop-up box on a tablet game asks: 'Type your first and last name and your mom's name to join our club!' Should you show your ID details here?",
      choices: [
        "No—do not share identifying details with an unknown online requester; check with a trusted adult instead",
        "Yes—always type your full name whenever a screen asks politely",
        "Yes—type your caregiver's name first and your own name second",
      ],
      correct: 0,
    },
    sort: {
      prompt: "Sort each situation into appropriate place to show your ID card/AAC info or keep your identifying info private.",
      pairs: [
        ["Staffed store service desk when separated from caregiver", "Appropriate to show ID info"],
        ["School office worker checking your pickup plan", "Appropriate to show ID info"],
        ["Unknown chat message inside a tablet game", "Keep info private"],
        ["Unfamiliar person walking past on the sidewalk", "Keep info private"],
      ],
    },
    check: {
      prompt: "During a pretend role-play at the zoo help booth, Leo feels too shy to speak aloud when the uniformed booth worker asks his name. What is another great way Leo can share his details?",
      choices: [
        "Leave the booth and walk toward the parking lot",
        "Present his fictional character ID card or play his AAC 'My Name and Caregiver' message",
        "Make up a silly cartoon name so the worker has to guess",
      ],
      correct: 1,
    },
    reteach:
      "Let's practice with our two green-and-red audience mats! On the green mat sits our designated in-person helper at a staffed desk—here we calmly hold up our fictional ID card (Maya Lin, caregiver Sam Lin) or tap our AAC button so they can page Sam right away. On the red mat sits an unknown online screen or random passerby—here our card stays tucked safely in our pocket! Knowing WHO gets the card is just as important as carrying it.",
    transfer: {
      setting: "checking in at the community center desk",
      prompt: "At a pretend community-center family fair, our fictional character Eli Diaz gets separated from his aunt, Rosa Diaz, and reaches the main lobby desk. What information helps the lobby worker reunite them?",
      choices: [
        "The name of Eli's favorite superhero movie",
        "The color of Eli's sneakers and backpack",
        "Eli Diaz's full name and his caregiver Rosa Diaz's name via speech, card, or AAC",
      ],
      correct: 2,
    },
    show: {
      prompt: "Compare two pretend scenarios: (A) A staffed airport help counter worker asks our character for her name and caregiver's name; (B) An unknown online video chat asks for the same details. Which choice handles BOTH scenarios safely?",
      choices: [
        "Present the fictional ID card or AAC info to the staffed counter helper in A, and keep it private from the unknown online requester in B",
        "Share the fictional ID details in both A and B so everyone knows who you are",
        "Keep the card hidden in A and type the full names into the online chat in B",
      ],
      correct: 0,
      rubric: {
        what: "presenting fictional learner and caregiver names via speech, card, or AAC to a designated helper while keeping details private online",
        notYet: "Shares identifying details with an unknown online contact or cannot present the fictional name and caregiver info in role-play.",
        partly: "Presents the fictional ID card or AAC message to a designated helper and distinguishes online contexts after one cue.",
        yes: "Accurately presents fictional first/last name and caregiver name to a designated helper via card, AAC, or speech and distinguishes that from an unknown online requester.",
      },
    },
  },

  "aivo.life.1.ask-peer-for-turn": {
    materials: "shared tabletop building bricks, a 'My turn next?' AAC picture card, a 'Two more minutes' peer card, and a turn marker",
    teach:
      "Working and playing beside classmates is fun when everyone has a respectful way to share materials! If a classmate is using the big blue paint roller or the train track you want, grabbing it can cause upset feelings or broken toys. Instead, we can walk over, wait for a pause, and make a clear request using words, sign, pointing, or our AAC card: 'May I have a turn next?' Sometimes a friend says 'Yes, here you go!'—and sometimes a friend says 'Not yet, I am still building.' Hearing 'not yet' does NOT mean you asked wrong! It simply means we respect their boundary and plan our next step, like waiting for the next turn or picking a second activity meanwhile.",
    guided: {
      prompt: "Your classmate Zoe is using the sparkly green gel pen you would like for your card. How can you request a turn clearly without grabbing?",
      choices: [
        "Snatch the green pen out of Zoe's hand while she looks away",
        "Use words, sign, or your AAC card to ask, 'Can I use the green pen when you finish?'",
        "Sit silently across the room and hide Zoe's eraser",
      ],
      correct: 1,
      hint: "Choose a calm request that lets Zoe know what you want while respecting that she is holding it right now.",
    },
    practice: {
      prompt: "You use your AAC device to politely ask Ben for a turn with the toy dump truck. Ben replies, 'I need three more minutes to finish my bridge.' What is a respectful next option?",
      choices: [
        "Push Ben's bridge over because he did not say yes right away",
        "Keep poking Ben's arm every second until he drops the truck",
        "Accept Ben's answer, say or tap 'Okay, my turn next,' and play with another truck while waiting",
      ],
      correct: 2,
    },
    sort: {
      prompt: "Match each turn-taking situation to the respectful communication move that fits it.",
      pairs: [
        ["Wanting to use a shared magnifying glass", "Ask 'May I have a turn next?' with words, sign, or AAC"],
        ["Peer says 'Yes, we can trade!'", "Say thank you and share the space kindly"],
        ["Peer says 'Not yet, I am almost done'", "Respect their turn and wait or choose another material"],
        ["Finishing your own turn with a shared tool", "Pass it to the friend who asked next"],
      ],
    },
    check: {
      prompt: "Devon asks Mia with his sign and picture card if he can use the puzzle board next, and Mia says she wants to finish the last four pieces first. Did Devon make a mistake when he asked?",
      choices: [
        "No—Devon asked clearly and respectfully, and Mia is allowed to finish her turn before sharing",
        "Yes—asking is only right when the classmate hands the toy over immediately",
        "Yes—Devon should never ask classmates to share materials",
      ],
      correct: 0,
    },
    reteach:
      "Let's rehearse our Ask-and-Listen loop with two cards! Card 1 is YOUR voice: tap 'My turn next?' or sign 'please turn'. Card 2 is your FRIEND'S answer—it might be 'Sure!' OR it might be 'Wait a bit'. Both answers are okay! If they say 'Sure', awesome! If they say 'Wait a bit', we give a calm nod, set our turn marker nearby, and pick a cozy backup job until they finish. You asked like a pro either way!",
    transfer: {
      setting: "at the classroom sensory sand table",
      prompt: "At the sand table, your partner is scooping with the only blue sifter. You tap your AAC phrase 'Share sifter next?' and your partner holds up one finger for 'one more scoop'. What keeps play going smoothly?",
      choices: [
        "Grab the sifter out of the sand bucket before the scoop ends",
        "Wait patiently for that one scoop, then take your turn when your partner passes it",
        "Walk away and knock over the sand cups on the shelf",
      ],
      correct: 1,
    },
    show: {
      prompt: "In an art-table role-play, a classmate is using the shared star hole-puncher. You want to punch two stars on your bookmark. Which full interaction shows great peer turn-taking?",
      choices: [
        "Take the hole-puncher from the table without saying anything",
        "Yell that the hole-puncher belongs only to you",
        "Ask for a turn via speech, sign, or AAC, listen to your peer's reply, and negotiate waiting or trading if they need a moment more",
      ],
      correct: 2,
      rubric: {
        what: "requesting a turn or shared material from a peer via speech, sign, or AAC and responding respectfully even when a peer says not yet",
        notYet: "Grabs shared materials without signaling or pushes back physically when a peer asks to finish first.",
        partly: "Uses a clear request to ask for a turn and accepts a peer's wait response after one adult coaching cue.",
        yes: "Independently requests a turn or shared item through speech, sign, pointing, or AAC, recognizes the peer's response, and negotiates a next option calmly.",
      },
    },
  },

  "aivo.life.1.show-preference-reason": {
    materials: "choice-time picture cards (quiet reading nook, play clay, puzzle table, music headphones) and reason symbol cards (quiet, soft, fun, comfy grip)",
    teach:
      "During choice time, YOUR preferences matter—there is no single 'best' activity that every child has to pick! Saying or showing WHAT you choose AND adding a simple reason helps teachers and friends understand what feels good or works best for your body and mind. Maybe you pick the quiet reading nook because the hallway feels loud, or soft play clay because squishing feels calm on your hands, or jumbo markers because the chunky shape is comfortable to grip. Sensory reasons, access reasons, and pure-fun reasons are all awesome reasons!",
    guided: {
      prompt: "During free choice, Elena picks the quiet pillow corner instead of the loud drum table. Which reason symbol connects directly to why Elena chose the pillow corner?",
      choices: [
        "Because the pillow corner is calm and quiet for her ears",
        "Because drums are made out of wooden frames",
        "Because lunch is served at twelve o'clock",
      ],
      correct: 0,
      hint: "Look for the reason that explains what Elena likes or needs about the quiet pillow corner.",
    },
    practice: {
      prompt: "At art choice time, Theo chooses jumbo triangular crayons over thin round pencils. Which AAC message pairs his choice with a clear access or comfort reason?",
      choices: [
        "I pick jumbo crayons because Tuesday comes after Monday",
        "I pick jumbo crayons because the chunky shape feels easier and comfier to hold",
        "I pick jumbo crayons because the art bin is painted blue",
      ],
      correct: 1,
    },
    sort: {
      prompt: "Match each child's choice-time pick to a meaningful personal or sensory reason that connects with it.",
      pairs: [
        ["Noise-reducing headphones at the desk", "Helps loud room sounds feel softer"],
        ["Warm soft play clay", "Feels calm and squishy to press"],
        ["Animal floor puzzle", "I enjoy fitting big pictures together"],
        ["Seated beanbag reading spot", "Feels cozy and steady for my body"],
      ],
    },
    check: {
      prompt: "Most classmates pick the bright finger-paint station, while Riley chooses dry colored pencils and taps 'Clean hands — no sticky paint' on AAC. How should we respond to Riley's choice?",
      choices: [
        "Tell Riley to use wet finger paint because most classmates picked it",
        "Say that sensory reasons do not count as real reasons",
        "Honor Riley's choice because she clearly connected what she picked with what feels comfortable for her hands",
      ],
      correct: 2,
    },
    reteach:
      "Let's build a simple two-part sentence strip: 'I choose [WHAT] because [WHY].' Put any choice card you genuinely want in the first box—say, the puzzle table or the quiet tent. Now pick a reason card for the second box that tells us WHY you like or need it—maybe 'quiet', 'soft', 'cozy', or 'fun with blocks'. Your choice belongs to you; adding the 'because' helps everyone understand you!",
    transfer: {
      setting: "picking a snack seat in the cafeteria",
      prompt: "At a family picnic, you can sit on the grassy blanket in the bright sun or at the shaded wooden bench near a tree. If you pick the shaded bench, which sentence gives a clear reason tied to your comfort?",
      choices: [
        "I choose the shaded bench because the shade keeps the bright sun out of my eyes",
        "I choose the shaded bench because apples grow on farms",
        "I choose the shaded bench because my shoes have blue stripes",
      ],
      correct: 0,
    },
    show: {
      prompt: "Choose between two accessible classroom activities—listening to an audiobook with headphones or building a marble track—and pick the response that clearly pairs a choice with a meaningful reason.",
      choices: [
        "Point to the marble track and say nothing about why it appeals to you",
        "Select listening to an audiobook and add the reason 'It lets me relax and hear a favorite story quietly'",
        "Pick an activity only because someone else pointed to it first, without connecting a reason",
      ],
      correct: 1,
      rubric: {
        what: "expressing a personal choice during choice time and pairing it with a meaningful fun, sensory, or access reason",
        notYet: "Selects an activity without connecting any reason symbol, word, or AAC message, or pairs an unrelated fact.",
        partly: "States or points to a preferred activity and adds a connected reason after viewing a 'because' card prompt.",
        yes: "Independently expresses a genuine activity choice paired with a connected personal, sensory, or access reason via speech, sign, symbol, or AAC.",
      },
    },
  },

  // ─────────────────────────────── GRADE 2 ───────────────────────────────

  "aivo.life.2.cross-with-signal": {
    materials: "a tabletop intersection mat with pedestrian signal cards (raised orange hand, white walking figure, accessible push button), a toy turning car, and an adult-helper token",
    teach:
      "At a busy street corner with traffic lights, a pedestrian signal gives us helpful information—yet the signal is only ONE part of staying safe! First, stop at the curb or ramp beside your adult helper. Second, if the pole has a crosswalk request button, press it once (or signal your helper to press it) and wait calmly while the raised orange hand means 'Do Not Walk.' Third, when the white walking figure appears or the accessible audio chirp sounds, do NOT step off blindly—check left, right, left, and watch closely for turning cars together with your adult before crossing.",
    guided: {
      prompt: "You and your caregiver press the crosswalk button and wait until the white walking figure lights up. Just then, a silver SUV starts turning right across your painted stripes. What should you do next?",
      choices: [
        "Step into the lane right away because the walking figure is lit",
        "Stay paused at the curb with your caregiver until the turning car stops or clears",
        "Press the crosswalk button ten times to turn the car around",
      ],
      correct: 1,
      hint: "A lit walking figure does not build a wall against turning cars—always check moving vehicles with your adult!",
    },
    practice: {
      prompt: "You arrive at a controlled intersection with your adult helper and see a solid glowing orange hand across the street. Which action belongs right now?",
      choices: [
        "Start walking across slowly while waving at drivers",
        "Walk into the street halfway and pause on the yellow stripe",
        "Stop at the curb, press the request button if present, and wait beside your adult for the walk indication",
      ],
      correct: 2,
    },
    sort: {
      prompt: "Match each controlled-crossing signal or step to what your crossing team should do.",
      pairs: [
        ["Crosswalk push button on the pole", "Press once or direct your adult to request a walk phase"],
        ["Solid raised orange hand", "Stay stopped on the sidewalk and wait"],
        ["White walking figure lights up", "Check all lanes and turning cars with your adult before starting"],
        ["Flashing orange hand while still on the curb", "Wait for the next full walk signal instead of starting late"],
      ],
    },
    check: {
      prompt: "Gabe says that once the white walking figure appears on the corner sign, he does not need to look for cars anymore because drivers always stop automatically. Why is checking traffic still essential?",
      choices: [
        "A turning or distracted driver might not see pedestrians right away, so checking traffic with an adult adds crucial protection",
        "The white walking figure actually means cars are allowed to drive on the sidewalk",
        "Signals only work during rainy weather and shut off in sunshine",
      ],
      correct: 0,
    },
    reteach:
      "Let's trace our Four-Step Signal Check on the tabletop intersection mat: Stop, Press, Wait, Look! Put our tokens behind the curb line—STOP! Tap the push-button card once—PRESS! See the orange hand? Freeze—WAIT! Now flip to the white walking figure—do we zoom off? No! Turn heads left, right, left, and peek over our shoulder for turning cars with our adult—LOOK! Only when both the signal AND the traffic check say clear do we cross together.",
    transfer: {
      setting: "crossing to the downtown library entrance",
      prompt: "Outside the downtown library, the pedestrian signal switches to the walking figure and plays its accessible audio tone, while a delivery bicycle is still coasting through the turn lane. What should you indicate via voice or AAC to your adult?",
      choices: [
        "Cross immediately before the bicycle reaches the crosswalk",
        "Wait at the curb until the bicycle passes and the crosswalk is clear",
        "Turn off the sidewalk and cross in the middle of the block instead",
      ],
      correct: 1,
    },
    show: {
      prompt: "Walk through a complete controlled-crossing plan with your adult helper on the simulation mat from arriving at the corner to stepping into the crosswalk. Which full order keeps your safety plan intact?",
      choices: [
        "Press the button, step off during the orange hand, and look up halfway across",
        "Skip checking turning lanes whenever the white walking figure lights up",
        "Stop at the curb, press the request button if used, wait for the walk signal, check for moving or turning cars with your adult, then cross together",
      ],
      correct: 2,
      rubric: {
        what: "combining controlled pedestrian signals with an active traffic check for moving and turning vehicles alongside an adult helper",
        notYet: "Signals to cross during the orange hand or steps off immediately on the walk symbol without checking turning vehicles.",
        partly: "Stops, identifies the request button, and waits for the walk symbol, then checks turning traffic after one adult prompt.",
        yes: "Independently sequences stopping, pressing the button where used, waiting for the walk signal, and checking moving/turning traffic with the adult via pointing, sign, or AAC.",
      },
    },
  },

  "aivo.life.2.find-signs-building": {
    materials: "a mock community-center hallway map, restroom/exit/arrow sign cards, a 'Wet Floor / Blocked' barrier card, and a help AAC card",
    teach:
      "Big public buildings like libraries, museums, and community centers can have lots of hallways, so overhead and wall signs act like helpful guideposts! Restroom signs show figures—and often an accessible wheelchair symbol—with arrows pointing down the correct corridor. Illuminated EXIT signs mark doors leading outside. Sometimes on an outing, though, a sign is confusing, a restroom hallway is blocked for cleaning, or a back door says 'Emergency Exit Only — Alarm Will Sound.' Whenever a route is blocked or a sign looks unclear, we pause and ask our adult helper or a staffed desk worker instead of pushing through an unverified door!",
    guided: {
      prompt: "On our community-center map, you follow the Restroom arrow down Hall B and spot a yellow gate reading 'Closed for Cleaning'. What is the smart next move?",
      choices: [
        "Pause at the gate and signal your adult helper or front desk via voice, sign, or AAC to find another open restroom",
        "Climb over the yellow cleaning gate to use the closed restroom anyway",
        "Push open a metal back door labeled 'Staff Only — Alarm'",
      ],
      correct: 0,
      hint: "When your planned route is blocked, who can help you locate the next open, safe restroom?",
    },
    practice: {
      prompt: "You are ready to leave the neighborhood art museum with your caregiver and spot two doors: Door A has a glowing green EXIT sign beside the glass main lobby doors, while Door B has a red warning bar reading 'Emergency Exit Only — Alarm Will Sound'. Which doorway is meant for leaving normally?",
      choices: [
        "Door B with the alarm warning bar",
        "Door A by the glass main lobby exit sign",
        "A dark unlocked janitor closet next to the stairs",
      ],
      correct: 1,
    },
    sort: {
      prompt: "Match each public building sign or barrier to what it tells visitors during a supervised outing.",
      pairs: [
        ["Restroom sign with a right arrow", "Turn right to reach the toilets and sinks"],
        ["Accessible wheelchair restroom icon", "Marks a spacious, step-free restroom"],
        ["Main lobby EXIT sign", "Regular route for leaving the building safely"],
        ["Confusing sign or 'Closed' barrier", "Time to pause and ask an adult helper or desk worker"],
      ],
    },
    check: {
      prompt: "At a busy recreation center, Rosa sees two restroom arrows pointing in opposite directions near a hallway corner and feels unsure which way to roll. What should Rosa do?",
      choices: [
        "Keep rolling down random empty hallways until she guesses right",
        "Push open the first unlabeled gray door she sees",
        "Pause by the corner and use her voice, sign, or AAC help card to check with her adult helper or a staff desk",
      ],
      correct: 2,
    },
    reteach:
      "Let's walk our little pointer down the mock building hallway like a treasure map! First, look UP and AHEAD for big clear signs—Restroom or Exit—and check which way the arrow points. Second, check the floor path in front of you: is it open and clear? Awesome, keep moving with your group! If you spot a 'Closed' cone, an 'Alarm Only' sticker, or two confusing arrows, stop like a statue and tap your Help card so a grown-up checks with you.",
    transfer: {
      setting: "exploring a neighborhood science hall",
      prompt: "During a class trip to the science hall, you need the restroom and spot a sign overhead showing a restroom icon with an elevator picture and 'Floor 2'. Why is noticing that second icon helpful?",
      choices: [
        "It tells you and your helper that the accessible restroom is reached by taking the elevator up to Floor 2",
        "It means visitors must exit the entire museum to find a sink",
        "It warns that no restrooms exist anywhere inside the building",
      ],
      correct: 0,
    },
    show: {
      prompt: "In our building simulation, you follow an Exit arrow toward the front lobby, then discover a maintenance rope blocking that corridor. Which action keeps you safe and on track?",
      choices: [
        "Duck underneath the maintenance rope to reach the front door alone",
        "Stop at the rope and use voice, sign, or AAC to ask your adult helper for an approved alternate exit",
        "Open an unmarked back service door leading into a delivery alley",
      ],
      correct: 1,
      rubric: {
        what: "following restroom and exit signs in a public building, recognizing confusing signs or blocked paths, and requesting help instead of using unverified exits",
        notYet: "Ignores directional arrows, enters blocked areas, or selects an unverified staff/alarm door without consulting an adult.",
        partly: "Follows clear restroom and exit signs independently and asks for help at a blocked corridor after one reminder.",
        yes: "Uses restroom and exit signs accurately to navigate the building simulation, identifies confusing signs or barriers, and requests adult help via speech, sign, or AAC.",
      },
    },
  },

  "aivo.life.2.request-at-counter": {
    materials: "a pretend bakery and library counter board, illustrated menu cards, an AAC order strip, and pretend food and book props",
    teach:
      "Ordering a snack at a bakery counter or asking for a book at a library desk is a great way to build everyday independence! First, look at the picture menu or shelf to pick an item that is actually available. Second, when it is your turn at the counter, make your request clearly—using spoken words, pointing to the menu picture, signing, or playing your AAC order strip (for example, 'One blueberry muffin, please'). Third, once the worker hands you the item, take a quick moment to check that it matches what you asked for! If there is a mix-up—like receiving a plain bagel instead of a muffin—you can calmly speak up or tap 'Excuse me, I asked for the muffin' so they can fix it.",
    guided: {
      prompt: "At our practice bakery counter, the menu offers apple slices, cheese crackers, and oat muffins. You point to the oat muffin and tap 'Oat muffin, please' on your AAC board. The clerk accidentally hands you apple slices. What is the best next step?",
      choices: [
        "Drop the apple slices on the counter and walk away upset",
        "Keep the apple slices silently even if you cannot eat apples",
        "Calmly show your menu picture or AAC strip and say, 'Excuse me, I ordered the oat muffin'",
      ],
      correct: 2,
      hint: "Checking your item lets you politely clear up honest mix-ups right at the counter!",
    },
    practice: {
      prompt: "You walk up to the practice cafe counter where the illustrated board lists: Water, Milk, Pretzel, Banana. You want a pretzel. Which counter request makes your choice clearest to the server?",
      choices: [
        "Pointing to the pretzel picture or tapping 'One pretzel, please' on your AAC device when it is your turn",
        "Pointing vaguely toward the whole ceiling without naming an item",
        "Asking for a hot pizza that is not listed on the menu board",
      ],
      correct: 0,
    },
    sort: {
      prompt: "Match each step of a service-counter visit to why it helps the interaction go smoothly.",
      pairs: [
        ["Check the illustrated menu board first", "Makes sure your chosen item is actually available"],
        ["Speak, sign, point, or play AAC clearly", "Helps the counter worker understand your exact order"],
        ["Look at the item handed to you", "Verifies it matches what you requested"],
        ["Ask calmly for a correction if mixed up", "Fixes honest mistakes respectfully at the counter"],
      ],
    },
    check: {
      prompt: "Jada asks for a red library folder at the supply counter using her picture card, receives a red folder, checks it, says 'Thank you!' with her AAC voice, and steps aside for the next person. Why was checking the item important?",
      choices: [
        "Because workers only hand out blue folders on Tuesdays",
        "Because checking confirms she received the right item before leaving the counter",
        "Because customers must inspect every item on the shelf behind the clerk",
      ],
      correct: 1,
    },
    reteach:
      "Let's rehearse our four-beat Counter Rhythm using our picture strip: Pick, Ask, Check, Thank! Beat 1, PICK: spot an available item on the picture menu. Beat 2, ASK: hold up the card, point, speak, or tap your AAC button clearly. Beat 3, CHECK: peek at what lands in your hand—does it match? If yes, Beat 4, THANK! If not, calmly point to your card and ask for a swap. Four smooth beats every time!",
    transfer: {
      setting: "picking up a library hold book",
      prompt: "At the public library desk, you use your AAC card to request the animal book about penguins that your caregiver reserved. The librarian hands you a book about volcanoes by mistake. What should you do?",
      choices: [
        "Hide the volcano book behind a chair and leave without a book",
        "Check out the volcano book even though you needed the penguin book",
        "Politely show your penguin-book card or tell the librarian so they can check the hold shelf again",
      ],
      correct: 2,
    },
    show: {
      prompt: "Walk through a full practice counter visit where you want a cheese cracker pack from the menu board, and the server mistakenly hands you a juice box. Which sequence handles the whole exchange accurately?",
      choices: [
        "Communicate your cheese-cracker request clearly via words, picture, sign, or AAC, notice the juice box does not match, ask calmly for the crackers, and accept the corrected item",
        "Wait behind the shelf silently until the worker guesses what you might like",
        "Take the juice box without looking and realize the mistake only after arriving home",
      ],
      correct: 0,
      rubric: {
        what: "selecting an available item at a service counter, communicating the request clearly, checking the received item, and requesting a correction when needed",
        notYet: "Leaves the counter without communicating a clear choice or accepts a mismatched item without checking.",
        partly: "Communicates the counter request independently and checks or requests a correction after one adult cue.",
        yes: "Independently selects an available item, requests it via speech, picture, sign, or AAC, checks the received item, and calmly asks for a fix if it does not match.",
      },
    },
  },

  "aivo.life.2.choose-weather-clothing": {
    materials: "weather forecast picture cards (rainy, chilly wind, sunny hot, snowy) and layered clothing cards including tag-free and adaptive options",
    teach:
      "Checking the window or a local weather picture card in the morning helps us pick clothing layers that keep our bodies comfortable all day! Rainy skies call for water-resistant layers like a raincoat or poncho and closed-toe boots; chilly wind calls for cozy layers like a soft fleece or hoodie; hot sunshine calls for light breathable fabrics and a sun hat. Just as important: every body has its own sensory and access needs! If scratchy wool bothers your skin, a soft tag-free cotton fleece keeps you just as warm; if stiff coats feel awkward over wheelchair armrests, a warm zip-front cape or soft layered sweatshirt works wonderfully. One single outfit never has to fit everybody.",
    guided: {
      prompt: "Look out the classroom window and check today's forecast card: gray clouds and steady raindrops falling on the sidewalk. Which choice matches the rainy weather while honoring comfort?",
      choices: [
        "Open sandals and a sleeveless tank top",
        "A soft waterproof rain jacket or adaptive rain poncho with closed water-friendly shoes",
        "Thick snow pants with heavy winter mittens on a mild rainy spring day",
      ],
      correct: 1,
      hint: "Look for layers that shed raindrops and keep feet dry without overheating.",
    },
    practice: {
      prompt: "The morning forecast picture shows bright sun and very warm temperatures (88 degrees). Maya hates tight hats on her forehead, so which weather-smart choice works best for her?",
      choices: [
        "A heavy fleece winter parka zipped up to her chin",
        "Thick wool mittens and tall fleece-lined snow boots",
        "A light breathable cotton t-shirt, comfy shorts, sunscreen with adult help, and choosing shade or a loose visor if comfy",
      ],
      correct: 2,
    },
    sort: {
      prompt: "Match each local weather forecast picture to a comfortable clothing layer that fits those conditions.",
      pairs: [
        ["Pouring rain and puddles", "Waterproof rain jacket or poncho and rain boots"],
        ["Bright sun and hot afternoon", "Light breathable shirt and sun protection"],
        ["Crisp windy autumn morning", "Soft tag-free sweatshirt or layered jacket"],
        ["Snowflakes and freezing air", "Warm insulated coat, soft hat, and cozy gloves or mittens"],
      ],
    },
    check: {
      prompt: "Sam's classmate wears a thick scratchy wool sweater on a chilly 45-degree morning, while Sam wears a soft tag-free cotton long-sleeve shirt under a zip-up fleece hoodie. Is Sam's outfit also a good match for chilly weather?",
      choices: [
        "Yes—Sam matched the chilly weather with warm layers that also feel comfortable for his sensory needs",
        "No—everyone in second grade must wear an identical wool sweater when it is chilly",
        "No—zip-up hoodies only belong on hot summer beaches",
      ],
      correct: 0,
    },
    reteach:
      "Let's use our two-question Dress-Smart Check! Question 1: Look at the weather card—is it Hot, Chilly, Rainy, or Snowy? Question 2: Check your own comfort—which layer protects me from that weather AND feels soft and easy to wear on my body? Rainy plus hates tight cuffs = loose snap rain poncho! Chilly plus hates itchy tags = soft tag-free fleece! Weather plus personal comfort equals a winning outfit.",
    transfer: {
      setting: "packing a cubby layer for a changeable spring day",
      prompt: "Today's local forecast starts cool and breezy in the morning, then turns warm and sunny for afternoon recess. Which dressing plan handles both parts of the day smoothly?",
      choices: [
        "Wear only a heavy non-removable winter jumpsuit all day",
        "Wear a light t-shirt underneath an easy-to-remove zip jacket or soft cardigan",
        "Wear no outer layer at all during the breezy morning walk",
      ],
      correct: 1,
    },
    show: {
      prompt: "The forecast picture shows snowy sidewalks and freezing wind outside. Choose the clothing plan that connects the snowy forecast to safe warmth while honoring personal access or sensory needs.",
      choices: [
        "Put on a thin swim shirt and flip-flops because they feel quick to pull on",
        "Skip checking the forecast and wear whatever sat on top of the laundry basket",
        "Layer a warm tag-free shirt, insulated easy-fasten coat, warm boots, and soft mittens or fleece gloves to match the freezing snow",
      ],
      correct: 2,
      rubric: {
        what: "matching clothing layers to observed or forecast weather conditions while honoring personal sensory and access needs",
        notYet: "Selects clothing mismatched to the depicted weather (such as summer shorts for freezing snow) without connecting weather clues.",
        partly: "Picks a weather-appropriate layer after one forecast cue and explains the link when offered two choices.",
        yes: "Uses the window or forecast picture to choose fitting clothing layers, connects the choice to weather via pointing/AAC, and accounts for personal sensory or access comfort.",
      },
    },
  },

  "aivo.life.2.fasten-shoes-independently": {
    materials: "practice shoe models with shoelaces, hook-and-loop straps, elastic lock-laces, and pull-tab zippers, plus a 'Check Secure' checklist card",
    teach:
      "Fastening our shoes securely keeps our feet safe and steady whether we walk, run, push a wheelchair, or use a walker—so we never trip over loose flaps or untied laces! There are MANY great accessible ways to fasten shoes: tying classic shoelaces into a snug bow, pressing hook-and-loop straps firmly flat, zipping up side-zip boots with a big pull tab, tightening elastic lock-laces, or using your AAC board to direct a helper step by step. True independence means being in charge of your footwear routine and checking that both shoes feel snug and safe before you move!",
    guided: {
      prompt: "You just pulled on your sneakers with hook-and-loop straps before recess. Before standing up to head outside, what quick check makes sure your footwear is ready for movement?",
      choices: [
        "Press both straps firmly flat and gently wiggle your heels to confirm the shoes stay snug without loose ends",
        "Leave the top strap sticking straight out to the side so air gets in",
        "Take one shoe back off and carry it in your pocket",
      ],
      correct: 0,
      hint: "Look down and feel both straps—should any flap hang loose before you walk or move?",
    },
    practice: {
      prompt: "Keiko uses elastic lock-laces with a squeeze toggle on her sneakers because small knotted bows hurt her fingers. After sliding her feet in and cinching the toggles snug, she checks both toes and heels. Did Keiko fasten her shoes securely?",
      choices: [
        "No—only double-knotted string laces count as secured footwear",
        "Yes—using an accessible closure that holds both shoes snugly and checking the fit is strong, independent self-care",
        "No—she should untie the elastic toggles so her shoes slip off easily",
      ],
      correct: 1,
    },
    sort: {
      prompt: "Match each accessible footwear closure to how you check that it is safely fastened.",
      pairs: [
        ["Traditional shoelaces", "Loops are pulled snug with no long ends dragging on the floor"],
        ["Hook-and-loop straps", "Straps are pressed flat across the fuzzy strip"],
        ["Side-zip adaptive boot", "Zipper pull is all the way up and tucked neatly"],
        ["AAC-directed fastening", "Directing a helper step by step and confirming both shoes feel snug"],
      ],
    },
    check: {
      prompt: "During hallway lineup, Mateo notices his left shoelace came untied and is trailing behind his heel. What is the safest thing for Mateo to do?",
      choices: [
        "Keep walking down the stairs and hope nobody steps on the lace",
        "Tuck only half of the wet lace under his sock while running",
        "Step safely to the side of the hall, tie the lace (or use his AAC/voice to direct a quick helper fix), and check that it stays off the floor",
      ],
      correct: 2,
    },
    reteach:
      "Let's practice our two-part Shoe-Ready Check right on the practice shoe models: Fasten, then Test! Step 1, FASTEN: use your best method—press the strap flat, pull up the zipper tab, cinch the lock-lace, tie the bow, or direct your helper's hands with your AAC strip. Step 2, TEST: look for dragging strings and give a gentle heel wiggle—does the shoe stay snug? Thumbs up, you are ready to roll or walk!",
    transfer: {
      setting: "putting on rain boots after indoor gym",
      prompt: "After gym class, you switch into adaptive side-zip boots with easy-grip ring pulls. One zipper catches halfway up near the ankle. What keeps your footwear secure before walking outside?",
      choices: [
        "Pause, slide the pull slightly down to clear the fabric, zip smoothly to the top (asking a helper if needed), and check that the boot feels snug",
        "Leave the boot unzipped halfway so the ankle flaps open in the puddles",
        "Pull as hard as possible until the zipper ring snaps off",
      ],
      correct: 0,
    },
    show: {
      prompt: "On the practice model or your own footwear, secure the closure using your accessible method and pick the statement that matches a safe, complete shoe check.",
      choices: [
        "Fasten only the right shoe and leave the left closure open for speed",
        "Secure both closures—whether laces, straps, zipper, elastic lock, or AAC-directed help—and confirm no loose straps or laces drag before moving",
        "Hide untied laces under the heel so you stand directly on top of the knots",
      ],
      correct: 1,
      rubric: {
        what: "securing footwear using laces, adaptive closures, or AAC-directed assistance and checking that both shoes are fastened safely",
        notYet: "Leaves closures unfastened or dragging on the floor without attempting or directing a secure fastening.",
        partly: "Fastens one shoe or completes the closure with one cue, and performs the snug-fit check when reminded.",
        yes: "Independently completes or directs (including with adaptive closures, grips, or AAC) secure fastening of both shoes and verifies they are ready for movement.",
      },
    },
  },

  "aivo.life.2.make-cold-snack": {
    materials: "a picture recipe card for crackers with sunbutter or cream cheese and a poured drink, child-safe dull spreader, small pouring pitcher, damp cloth, and allergy-check card",
    teach:
      "Making your own no-heat snack feels empowering and fun! Before touching food, we wash our hands and check our approved allergy and safe-food card so every ingredient is safe for our table. Next, we follow our picture recipe step by step using child-safe tools: scoop a small dab of sunflower-seed spread or cream cheese with a dull butter spreader, hold the cracker steady on a plate while spreading gently, and pour water from a small steady pitcher (stopping before the rim!). When we finish eating or prepping, we close every lid tightly, wipe crumbs or drips with a damp cloth, and return items to their labeled spots—and you can always direct each step with pointing, sign, or AAC.",
    guided: {
      prompt: "You washed your hands, checked the allergy-safe card, and set four crackers on your plate. Now it is time to spread cream cheese using your child-safe dull spreader. Which technique keeps the cracker intact and fingers safe?",
      choices: [
        "Use a sharp adult chef's knife directly in the palm of your hand",
        "Pile half the tub onto one cracker without using a plate",
        "Set the cracker flat on the plate, scoop a small dab on the dull spreader, and glide gently across",
      ],
      correct: 2,
      hint: "Holding the cracker flat on the plate and using a small dab on a dull spreader gives you steady control!",
    },
    practice: {
      prompt: "You are pouring cold water from a small practice pitcher into a plastic cup on the table. When should you tilt the pitcher back upright to stop pouring?",
      choices: [
        "When the water reaches about an inch below the top rim so it does not overflow",
        "Only after water spills over the rim onto the tablecloth",
        "Before a single drop leaves the spout",
      ],
      correct: 0,
    },
    sort: {
      prompt: "Match each part of our no-heat snack routine to when it happens in the recipe plan.",
      pairs: [
        ["Wash hands and check allergy-safe card", "Before touching food"],
        ["Spread gently with dull spreader and pour water steadily", "While preparing the snack"],
        ["Close lids tightly and return tub to cool storage", "During cleanup after prepping"],
        ["Wipe table crumbs and spills with a damp cloth", "Final cleanup step to leave space ready"],
      ],
    },
    check: {
      prompt: "After making crackers with sunflower-seed spread and pouring a cup of water, Devon eats his snack and immediately walks away leaving the spread lid off, crumbs on the table, and a damp puddle by the pitcher. What final steps finish the snack routine?",
      choices: [
        "Cover the mess with a paper napkin and leave the lid open",
        "Put the lid back on the spread, return items and utensils to their places, and wipe the crumbs and puddle with a damp cloth",
        "Pour extra water over the crumbs to rinse the wooden table",
      ],
      correct: 1,
    },
    reteach:
      "Let's break no-heat snack making into four clear picture cards on the counter: 1) Clean & Check (wash hands, check safe-food card); 2) Spread (small dab on a dull spreader on a plate); 3) Pour (slow steady tilt, stop below the top rim); 4) Clear (lids shut, wipe cloth across table, return tools). Whether your own hands move the spreader or you direct a helper with your AAC board, following cards 1 to 4 leaves both you and the kitchen smiling!",
    transfer: {
      setting: "making an after-school snack at the kitchen counter",
      prompt: "At home, your caregiver approves a no-heat snack of sliced banana, oat cereal, and poured milk from a small measuring cup. A little splash of milk lands next to your bowl while you pour. What should you do?",
      choices: [
        "Turn on the hot stove burner to dry up the milk splash",
        "Leave the wet milk puddle on the counter until tomorrow morning",
        "Grab a damp cloth or paper towel to wipe the spill cleanly and put the milk cap back on",
      ],
      correct: 2,
    },
    show: {
      prompt: "Look at the picture plan for preparing and clearing crackers with spread and a poured drink. Which complete sequence follows safety, food prep, and cleanup from start to finish?",
      choices: [
        "Wash hands and check the safe-food card, spread gently on a plate, pour stopping below the rim, then close lids, put items away, and wipe the surface",
        "Open the spread jar without washing hands, pour until the cup overflows, and leave utensils on the floor",
        "Wipe the clean counter first, skip checking allergies, and leave the spread lid sitting off all afternoon",
      ],
      correct: 0,
      rubric: {
        what: "following an allergy-safe no-heat snack plan using spreading and pouring, then wiping the surface and returning items",
        notYet: "Skips safe-tool steps or leaves lids open, spills unwiped, and items unreturned after preparing the snack.",
        partly: "Completes or directs spreading and pouring accurately and wipes/returns items after one visual or verbal cue.",
        yes: "Follows or directs (via pointing, sign, or AAC) the full safe no-heat recipe including safe spreading, controlled pouring, closing lids, wiping the surface, and putting items away.",
      },
    },
  },

  "aivo.life.2.login-logout": {
    materials: "laminated mock login and logout screen cards, a fictional practice picture-passcode card in a privacy folder, and a 'Signed In / Signed Out' status strip",
    teach:
      "When we use a shared school tablet or library computer, logging in opens our own learning space, and logging out locks it neatly when we finish! Your practice login might use a picture passcode—like 'Blue Bird + Yellow Star'—a short text password, or an accessible badge scan. While entering your fictional practice passcode, we keep it private by shielding the screen or folder so classmates do not copy it. Once you see your name or avatar in the corner, you know you are Signed In! And before handing the shared device to the next student, always tap Sign Out or Log Out so the screen returns to the login page and your account stays private.",
    guided: {
      prompt: "You are ready to enter your fictional practice picture-passcode ('Green Frog + Red Drum') on a shared classroom tablet, and a curious classmate leans right over your shoulder to watch. What is a smart privacy habit?",
      choices: [
        "Read your secret picture-passcode out loud across the classroom",
        "Tilt the screen or use your privacy folder and kindly ask for a little space while you sign in",
        "Write your passcode in giant marker on the classroom whiteboard",
      ],
      correct: 1,
      hint: "Passcodes work like personal locker keys—who should see them as you enter them?",
    },
    practice: {
      prompt: "You just finished your math practice on a shared school computer, and your avatar icon is still glowing in the top corner showing you are Signed In. What should you do before walking away from the desk?",
      choices: [
        "Leave your account wide open so the next classmate can tap inside your work",
        "Unplug the computer monitor cord from the wall",
        "Select Log Out or Sign Out and check that the screen returns to the Signed Out login page",
      ],
      correct: 2,
    },
    sort: {
      prompt: "Match each account-screen sign or habit to whether it happens at login, while signed in, or at logout.",
      pairs: [
        ["Shielding your practice passcode card", "Entering the account privately"],
        ["Seeing your character avatar in the top corner", "Recognizing the signed-in state"],
        ["Selecting the 'Log Out' button when done", "Closing your session on a shared device"],
        ["Seeing the empty 'Sign In' prompt again", "Confirming the account is safely signed out"],
      ],
    },
    check: {
      prompt: "Tariq taps his fictional login badge on the practice tablet, finishes his reading activity, and simply closes the tablet cover without tapping Log Out. What could happen when the next student opens that shared tablet?",
      choices: [
        "The next student would land right inside Tariq's open account and might accidentally change his work",
        "The tablet will permanently delete every app in the school",
        "Closing the cover always erases all passwords automatically",
      ],
      correct: 0,
    },
    reteach:
      "Think of a shared learning account like your own cozy cubby with a latch! Step 1, UNLOCK PRIVATELY: keep your practice picture card or password shielded from onlookers while you sign in using touch, keyboard, or your accessible switch/badge. Step 2, CHECK THE CORNER: spot your avatar—you are Signed In! Step 3, LATCH IT SHUT: when finished, tap Log Out and wait until the login screen returns so your cubby stays safe for tomorrow.",
    transfer: {
      setting: "finishing a reading quiz at the media-center desk",
      prompt: "At the school media center, you finish an interactive storybook on a shared desktop computer. Your teacher rings the cleanup chime. Which screen shows you are truly finished and ready to push in your chair?",
      choices: [
        "The storybook page with your character name still displayed at the top right",
        "The blank 'Sign In' login screen after you clicked Log Out",
        "A half-typed password box left open on the screen",
      ],
      correct: 1,
    },
    show: {
      prompt: "Show the complete secure cycle for using a fictional practice account on a shared classroom tablet from start to finish.",
      choices: [
        "Share your picture passcode with your table group, open the app, and walk away while signed in",
        "Skip signing in altogether and tap inside someone else's open avatar",
        "Keep your practice credential private while signing in via your accessible method, confirm the signed-in avatar, and log out when finished until the sign-in screen appears",
      ],
      correct: 2,
      rubric: {
        what: "entering a fictional practice credential privately using an accessible method, confirming signed-in status, and logging out completely afterward",
        notYet: "Displays practice credentials openly to onlookers or leaves the shared practice account signed in when finished.",
        partly: "Signs in privately with one reminder and logs out when prompted to check the corner status.",
        yes: "Independently keeps the fictional practice credential private during sign-in, identifies the signed-in state, and logs out completely until the signed-out screen appears.",
      },
    },
  },

  "aivo.life.2.sort-private-public": {
    materials: "fictional detail cards (favorite color, street address, school name, favorite animal, home phone, full name) and two sorting mats ('Okay to Share Widely' and 'Private / Check with Trusted Adult')",
    teach:
      "Not every piece of information about us belongs in front of the same audience! Fun everyday facts—like loving purple, liking soccer, or thinking otters are cool—are nonsensitive details that are completely okay to share widely with classmates or in a show-and-tell video. Private identifying details—like our home street address, our school's name, or our family's phone number—stay private unless a trusted adult approves. And notice a smart context clue about your name: sharing your name with a designated helper in person at a staffed school desk makes sense, while sharing your full name with an unknown requester online does NOT!",
    guided: {
      prompt: "Look at three fictional detail cards for our character Priya: 'Loves mango smoothies', '412 Oak Street', and 'Maple Grove Elementary'. Which card is okay to share widely without needing private permission?",
      choices: [
        "Loves mango smoothies",
        "412 Oak Street",
        "Maple Grove Elementary",
      ],
      correct: 0,
      hint: "Pick the fun favorite fact that does NOT tell strangers where Priya lives or goes to school.",
    },
    practice: {
      prompt: "A fictional game profile on the internet asks: 'Enter your home street address and the name of your elementary school so other players can see it!' Which sorting mat does this information belong on?",
      choices: [
        "Okay to Share Widely with all online players",
        "Private — do not post online and check with a trusted adult",
        "Share only the street number and keep the street name secret",
      ],
      correct: 1,
    },
    sort: {
      prompt: "Sort each fictional detail card onto whether it is generally okay to share widely or private information needing a trusted-adult check.",
      pairs: [
        ["Favorite fruit is strawberry", "Okay to share widely"],
        ["Favorite animal is sea turtle", "Okay to share widely"],
        ["Home street address (412 Oak Street)", "Private / Check with trusted adult"],
        ["Elementary school name and home phone number", "Private / Check with trusted adult"],
      ],
    },
    check: {
      prompt: "Why might sharing our fictional character's full name be appropriate with the school nurse in person, yet NOT appropriate in a chat box with an unknown online player?",
      choices: [
        "Because nurses never read typed letters on computers",
        "Because names change completely every time you go online",
        "Because audience matters—a designated in-person helper needs your name to help you, while unknown online requesters do not",
      ],
      correct: 2,
    },
    reteach:
      "Let's sort our cards using the 'Find Me?' test! Hold up any detail card and ask: 'Could a stranger use this clue to track down my house, my school, or my family?' If someone knows you love dinosaurs or blue sneakers, can they find your house? Nope—green mat, Okay to Share! If someone has your street address, phone number, or school name, could they locate you? Yes—yellow/red mat, Private, check with a trusted adult first!",
    transfer: {
      setting: "making an 'All About Me' poster for a public hallway fair",
      prompt: "Your class is hanging 'All About Me' posters in a busy community center lobby where lots of visitors walk past. Which detail is safest and most fun to put on a public lobby poster?",
      choices: [
        "My favorite weekend hobby is building cardboard rockets",
        "My home apartment number and the time nobody is home",
        "My caregiver's personal cell phone number in big letters",
      ],
      correct: 0,
    },
    show: {
      prompt: "Sort these three items for an unknown online game survey: (1) Favorite color green, (2) Home street address, (3) Full name and school name. Which choice sorts them accurately and explains the audience rule?",
      choices: [
        "Share all three freely because online game surveys are always private",
        "Keep favorite color private, yet type your street address and school name in the survey",
        "Favorite color is okay to share widely, while home address, school name, and full name stay private from unknown online requesters",
      ],
      correct: 2,
      rubric: {
        what: "sorting fictional details into okay-to-share versus private-needing-permission categories and adjusting for audience context",
        notYet: "Places address, phone number, or school name into okay-to-share widely or treats in-person helpers and unknown online requesters identically.",
        partly: "Sorts clear private vs. nonsensitive cards accurately and explains the audience difference for names after one cue.",
        yes: "Accurately sorts private identifying details and nonsensitive favorites, explains one choice with symbols or AAC, and distinguishes designated helpers from unknown online requesters.",
      },
    },
  },

  "aivo.life.2.use-learning-app": {
    materials: "mock learning-app home screen cards showing an assigned star icon, speaker/read-aloud button, hint icon, back arrow, and help card",
    teach:
      "Working in an assigned learning app gives you lots of control over your own learning! First, look for the assigned activity marker—like a gold star or your teacher's folder icon—so you open the right lesson instead of wandering into unassigned games. Inside the activity, listen or read each prompt carefully and use your built-in supports whenever YOU want them: tap the speaker button to hear a question read aloud again, tap the lightbulb hint icon if a step feels tricky, or use the Help or Exit control to ask your teacher when instructions still feel unclear. Using built-in supports is smart independent learning!",
    guided: {
      prompt: "Your teacher assigned the 'Shapes Level 2' activity marked with a gold star on the app home screen. Right beside it sits a bright game called 'Space Racing'. Which icon should you open first?",
      choices: [
        "Space Racing because its picture looks shiny",
        "Shapes Level 2 marked with the assigned gold star",
        "The teacher settings gear in the bottom corner",
      ],
      correct: 1,
      hint: "Look for the visual marker showing which activity is your assigned work today.",
    },
    practice: {
      prompt: "Halfway through your assigned reading app activity, you miss part of the spoken direction and feel unsure what to tap next. Which built-in app support helps you immediately?",
      choices: [
        "Tapping answers rapidly at random until the screen changes",
        "Closing the app completely and turning off the tablet",
        "Tapping the speaker read-aloud button to hear the prompt again, or tapping the help/hint icon",
      ],
      correct: 2,
    },
    sort: {
      prompt: "Match each learning-app control button to when a student can independently choose to use it.",
      pairs: [
        ["Gold star assigned icon", "Locating today's assigned learning activity"],
        ["Speaker read-aloud button", "Replaying directions as many times as needed"],
        ["Lightbulb hint icon", "Getting a helpful clue on a tricky step"],
        ["Help card or Exit arrow", "Signaling a teacher when an instruction remains unclear"],
      ],
    },
    check: {
      prompt: "Chloe taps the speaker button twice inside her math app so she can re-listen to a story problem before choosing her answer. Does using the speaker button mean Chloe cannot work independently?",
      choices: [
        "No—choosing your own built-in read-aloud support without waiting for an adult is strong independent learning",
        "Yes—independent learners are never allowed to tap read-aloud buttons",
        "Yes—she should guess after hearing the prompt only once",
      ],
      correct: 0,
    },
    reteach:
      "Think of your learning app like a personal toolkit you get to run yourself! Step 1: Spot the assigned star icon and open it. Step 2: Follow the prompt one question at a time. Step 3: If anything sounds fuzzy, check YOUR built-in tools—Speaker to hear it again, Hint for a clue, or Help/Exit to ask a grown-up. You stay in the driver's seat without needing an adult to tap every button for you!",
    transfer: {
      setting: "working on a spelling app during homework time",
      prompt: "At home, you open your assigned spelling lesson on the practice tablet, and one picture prompt looks blurry so you cannot tell what word it shows. What is the smartest next step?",
      choices: [
        "Give up and switch to watching cartoons instead",
        "Tap the read-aloud speaker button first, and if it is still unclear, tap your help button or ask your caregiver to check",
        "Type random letters twenty times until the screen freezes",
      ],
      correct: 1,
    },
    show: {
      prompt: "You are ready to complete an assigned science matching lesson inside your accessible learning app. Which workflow shows independent progress with learner-controlled supports?",
      choices: [
        "Open three unassigned games first and skip the starred lesson",
        "Wait with hands in your lap until an adult points to every single tap on the screen",
        "Find and launch the starred assigned lesson, follow each prompt using read-aloud or hints as needed, and use the help or exit control if stuck",
      ],
      correct: 2,
      rubric: {
        what: "locating an assigned learning-app activity, following its prompts, and using built-in supports or help/exit controls when unclear",
        notYet: "Opens unassigned games instead of the assigned task or stops completely without using read-aloud, hints, or help controls.",
        partly: "Opens the assigned activity independently and uses built-in speaker/hint or help controls after one cue.",
        yes: "Independently locates the assigned learning activity, follows its prompts with learner-controlled supports, and uses help/exit controls when directions are unclear.",
      },
    },
  },

  "aivo.life.2.build-routine-steps": {
    materials: "a reusable lunchbox, sealed pretend food containers, soft snack bag, reusable ice pack, spoon and napkin props, and word-and-picture lunch-plan cards",
    teach:
      "Packing a lunch is a practical sequencing puzzle! First, we build a word-and-picture plan showing the items from our approved lunch choices—such as a main container, a drink, a soft fruit or snack, a reusable ice pack if something needs to stay cool, and a napkin or spoon. Second, packing ORDER really helps keep everything fresh and tidy: check that lids snap shut tightly so nothing leaks, set sturdy heavy items like the drink bottle or hard container on the bottom, tuck soft items like a banana or sandwich on top so they do not get squished, add the napkin and utensil, and zip the bag shut. Third, hold your packed lunchbox beside your plan cards to double-check nothing was left on the counter!",
    guided: {
      prompt: "Your picture lunch plan lists: heavy thermos bottle, soft peach in a bag, reusable ice pack, and spoon. You are packing your lunchbox. Where should the soft peach go so it stays unbruised?",
      choices: [
        "On top of the sturdy thermos and containers, right before zipping the lid",
        "At the very bottom underneath the heavy thermos bottle",
        "Loose outside the lunchbox pocket with no bag",
      ],
      correct: 0,
      hint: "What happens to a soft peach if a heavy drink bottle presses down on top of it?",
    },
    practice: {
      prompt: "Before placing a container of applesauce or yogurt into your lunchbox, what quick storage check prevents a messy backpack leak?",
      choices: [
        "Tip the open container upside down inside the lunchbox",
        "Press around the whole rim to confirm the lid is snapped shut tightly",
        "Leave the lid sitting on the kitchen table so it opens faster at noon",
      ],
      correct: 1,
    },
    sort: {
      prompt: "Match each lunch-packing step card to why that step belongs in your lunch plan.",
      pairs: [
        ["Snap container lids firmly shut", "Prevents spills and leaks inside the bag"],
        ["Place sturdy heavy items on the bottom", "Keeps soft snacks on top from getting crushed"],
        ["Add a reusable ice pack when needed", "Helps cool foods stay fresh until lunchtime"],
        ["Compare packed bag to the picture plan", "Catches any missing spoon, napkin, or drink before leaving"],
      ],
    },
    check: {
      prompt: "Kai packs his approved lunchbox with his main container, crackers, and juice box, then glances at his four-card lunch plan and realizes his spoon card has no matching spoon inside the bag yet. Why did checking the plan help Kai?",
      choices: [
        "Checking the plan told Kai to throw out his crackers",
        "Checking the plan made the lunchbox lighter without food",
        "Comparing the bag against his picture plan helped him catch and add the missing utensil before school",
      ],
      correct: 2,
    },
    reteach:
      "Let's line up our five lunch-plan cards right beside the open lunchbox! Card 1: Clean hands & open bag. Card 2: Check lids & cool pack—click, click, tight! Card 3: Sturdy bottom—heavy drink or hard box goes in first. Card 4: Soft top & tools—soft snack, napkin, and spoon rest gently on top. Card 5: Zip & Check—touch each card one last time and confirm its twin is inside the bag! Simple, neat, and squished-free.",
    transfer: {
      setting: "packing a picnic tote for a class park trip",
      prompt: "You are helping build a word-and-picture plan to pack a picnic tote with a full water bottle, a bag of soft bread rolls, napkins, and an ice pack. Which packing order keeps the bread rolls fluffy?",
      choices: [
        "Place the ice pack and full water bottle at the bottom, place the soft bread rolls and napkins on top, then check off each card",
        "Place the bread rolls on the bottom, stack the full water bottle directly on top, and skip checking the cards",
        "Leave the water bottle uncapped beside the napkins so it pours faster",
      ],
      correct: 0,
    },
    show: {
      prompt: "Your approved word-and-picture lunch plan includes: sealed soup/pasta container, soft muffin, reusable ice pack, napkin, and fork. Which sequence builds and checks the packed lunch accurately?",
      choices: [
        "Put the soft muffin on the bottom, drop the fork in loosely without checking the lid, and skip reviewing the cards",
        "Confirm the container lid is tight, pack sturdy items and ice pack first, set the soft muffin, napkin, and fork on top, zip shut, and verify every item against your plan cards",
        "Pack only the napkin and ice pack because the lunchbox already feels full",
      ],
      correct: 1,
      rubric: {
        what: "building a word-and-picture packed-lunch plan, packing items in a safe damage-free order with storage support, and verifying against the plan",
        notYet: "Packs items without checking lids, crushes fragile items under heavy ones, or omits comparing packed items to the plan.",
        partly: "Sequences the lunch cards and packs items safely, then checks for a missing item against the plan after one cue.",
        yes: "Independently arranges word/picture lunch steps, packs or directs safe food-storage order (sealed lids, heavy below soft), and compares the finished lunch against the plan via objects or AAC.",
      },
    },
  },

  "aivo.life.2.fix-scrambled-routine": {
    materials: "five-card scrambled routine decks (washing hands, mailing a letter, watering a potted plant, setting up watercolors) and a numbered 1-to-5 sequence mat",
    teach:
      "When the steps of a five-step routine get scrambled out of order, silly or messy problems happen right away! Imagine trying to paint a watercolor picture if you skipped dipping the brush in water, or trying to dry your hands before rinsing off soapy suds—soap bubbles would end up all over the towel! To fix a scrambled five-card routine, we find what must start the task (Card 1), trace how each action sets up the very next one through Card 5, and then test our thinking by imagining what concrete problem would happen if one important step were skipped.",
    guided: {
      prompt: "Here are five scrambled cards for watering a classroom plant: (A) Put the watering can away, (B) Fill the small watering can at the sink, (C) Touch the soil to see if it feels dry, (D) Pour water slowly onto the soil, (E) Wipe up any stray drops on the sill. Which card belongs in slot 1 first?",
      choices: [
        "Put the watering can away",
        "Wipe up any stray drops on the sill",
        "Touch the soil to see if it feels dry",
      ],
      correct: 2,
      hint: "Before pouring any water, how do we check whether the plant even needs water today?",
    },
    practice: {
      prompt: "Look at this five-step handwashing routine: 1) Turn on water and wet hands, 2) Rub with soap, 3) Rinse bubbles off, 4) Turn off faucet, 5) Dry with towel. What concrete problem happens if someone skips step 3 (rinsing)?",
      choices: [
        "Slippery soap bubbles stay on their hands and get wiped all over the clean towel",
        "The faucet turns into a watering can automatically",
        "Hands become too dry before touching any water",
      ],
      correct: 0,
    },
    sort: {
      prompt: "Match each skipped routine step to the concrete everyday problem it causes.",
      pairs: [
        ["Skipping soap during handwashing", "Sticky paint or germs stay on skin"],
        ["Skipping putting a stamp on a mailed card", "The post office cannot mail the letter"],
        ["Skipping closing a marker cap after art", "The marker tip dries out before next time"],
        ["Skipping zipping a backpack pocket", "Folders and pencils spill onto the floor"],
      ],
    },
    check: {
      prompt: "Eli puts five watercolor-painting cards in this order: 1) Spread newspaper on table, 2) Fill water cup, 3) Paint picture, 4) Rinse brush clean, 5) Put supplies away. If Eli skipped spreading newspaper and filling the water cup, what would go wrong?",
      choices: [
        "The paper would turn into cardboard overnight",
        "Dry watercolor cakes would not paint smoothly without water, and stray drips could stain the bare desk",
        "The paintbrush bristles would disappear completely",
      ],
      correct: 1,
    },
    reteach:
      "Let's unscramble our five cards by acting out the 'Oops Test' with real props! Line up the five mailing-a-card pictures: write message, slip in envelope, seal flap, put address and stamp, drop in mailbox. Now pull one card—say, 'put address and stamp'—out of the row! Watch what happens when we hold the blank envelope over the mailbox: uh-oh, the mail carrier has no idea where it goes! Checking cause-and-effect shows us right where every card belongs.",
    transfer: {
      setting: "fixing a scrambled pet-feeding chart",
      prompt: "A five-step chart for filling a classroom fish tank feeder got jumbled: (1) Open food jar, (2) Tap one pinch into water, (3) Close jar lid tightly, (4) Wash hands, (5) Return jar to shelf. What real problem happens if step 3 (closing the lid tightly) is skipped?",
      choices: [
        "The fish learn how to open the classroom cabinet",
        "Water jumps out of the tank into the hallway",
        "Fish flakes spill if bumped or get damp and spoiled in the air",
      ],
      correct: 2,
    },
    show: {
      prompt: "Reorder these five scrambled cards for borrowing a library book: (A) Scan book at checkout desk, (B) Choose a book from the shelf, (C) Carry book safely in backpack, (D) Walk to the picture-book aisle, (E) Return to class line. Then pick the choice with both the valid order and what goes wrong if step A is skipped.",
      choices: [
        "Order: D, B, A, C, E — skipping scanning at the desk means the library does not know you checked out the book and the exit alarm may beep",
        "Order: C, E, A, D, B — skipping scanning makes the book heavier inside your desk",
        "Order: A, C, D, B, E — skipping walking to the aisle turns picture books into audio clips",
      ],
      correct: 0,
      rubric: {
        what: "reordering a scrambled five-step routine and demonstrating a concrete problem caused by skipping a necessary step",
        notYet: "Leaves the five cards scrambled in an unworkable order or cannot connect a skipped step to a concrete consequence.",
        partly: "Reorders all five cards accurately and explains a skipped-step consequence when given a visual prop cue.",
        yes: "Independently reorders five scrambled routine cards into a valid sequence and shows via props, pointing, or AAC a concrete problem caused by omitting a necessary step.",
      },
    },
  },

  "aivo.life.2.full-day-schedule": {
    materials: "a full-day picture-and-word schedule board (morning, midday, afternoon), a movable 'Now' clip, check-off tokens, and a 'Schedule Change' star card",
    teach:
      "A full-day schedule is your trusty roadmap from the moment you arrive in the morning, through lunch and midday recess, all the way to afternoon dismissal! Moving your 'Now' clip down the board and marking off each finished block keeps you oriented across the entire day—and when a special assembly or rainy-day indoor recess changes our plan, a bright 'Schedule Change' star card swaps right in so there are no jarring surprises. Everyone uses helpful cues to remember transitions—like a classroom chime, a vibrating watch, a visual arrow, or an agreed helper reminder—and tracking which cues help you best builds a schedule system that truly works for you!",
    guided: {
      prompt: "Your full-day board shows Morning (Arrival, Reading, Math), Midday (Lunch, Recess), and Afternoon (Science, Art, Pack Up). You just walked back inside from Recess and checked off the Recess box. Where should your 'Now' clip move next?",
      choices: [
        "Back up to Morning Reading",
        "Down to Afternoon Science right underneath Recess",
        "All the way past Pack Up before doing any afternoon classes",
      ],
      correct: 1,
      hint: "Find Recess in the Midday section and look at the very first box underneath it in the Afternoon section.",
    },
    practice: {
      prompt: "Rain starts falling right before Afternoon Outdoor Recess, so your teacher places a yellow 'Schedule Change' star card showing 'Indoor Movement' over the Recess tile. How does your full-day board help you handle that switch?",
      choices: [
        "You should take down the whole schedule board because plans changed once",
        "You still walk outside into the rain because the old card used to say Outdoor Recess",
        "You check the updated star card so you can see the new plan and still see what comes right after it",
      ],
      correct: 2,
    },
    sort: {
      prompt: "Match each full-day schedule feature to how it helps you move smoothly from morning through dismissal.",
      pairs: [
        ["Morning, Midday, Afternoon headers", "Divide the whole day into easy-to-scan chunks"],
        ["Movable 'Now' clip", "Highlights your current block at any hour"],
        ["Check-off tokens on finished blocks", "Show how far through the day you have already come"],
        ["Chosen transition cue (chime or helper nudge)", "Reminds you to glance at your board when an activity wraps up"],
      ],
    },
    check: {
      prompt: "During a busy Friday with a guest speaker, Omar checks his full-day board twice on his own and uses two gentle visual reminders from his teacher during afternoon transitions. How should Omar's team view those reminders?",
      choices: [
        "As helpful planning clues showing where afternoon transition cues support Omar best—not as a failure",
        "As proof that Omar should lose his visual schedule board next week",
        "As a reason to stop teaching afternoon Science and Art",
      ],
      correct: 0,
    },
    reteach:
      "A whole day looks long if we stare at ten boxes at once, so let's read our board in three friendly chapters! Chapter 1, MORNING: Arrival to Math. Chapter 2, MIDDAY: Lunch and Recess. Chapter 3, AFTERNOON: Science, Art, and Pack Up! Whenever our chime rings or our helper gives our agreed cue, we do two simple moves: check off the finished box, slide our 'Now' clip down one spot, and point or tap on AAC to name what is next.",
    transfer: {
      setting: "following a Saturday family day-trip plan",
      prompt: "Your family makes a full-day picture plan for Saturday: Morning (Breakfast, Farmers Market), Midday (Park Picnic), Afternoon (Library Story Hour, Home for Dinner). You just finished the Park Picnic and marked it done. Which activity is next?",
      choices: [
        "Farmers Market in the morning",
        "Library Story Hour in the afternoon",
        "Breakfast at the kitchen table",
      ],
      correct: 1,
    },
    show: {
      prompt: "Look at the full-day schedule board at 1:30 p.m.: Morning and Midday tiles are checked off, Science is marked done, Music is next, and Dismissal comes last. Which action shows confident full-day schedule use?",
      choices: [
        "Remove the 'Now' clip and leave every remaining tile unchecked until tomorrow",
        "Guess that Dismissal is happening right now without checking the afternoon section",
        "Verify Science is checked off, slide the 'Now' clip to Music, and point or use AAC to prepare for Music while keeping helpful transition cues available",
      ],
      correct: 2,
      rubric: {
        what: "using a full-day accessible schedule across morning, midday, and afternoon transitions with chosen support cues",
        notYet: "Does not reference the schedule board across day sections or cannot identify the next activity even with visual checkmarks.",
        partly: "Marks transitions and locates the next activity in one part of the day and extends across the full day with planned reminder cues.",
        yes: "Consistently marks completed blocks across morning, midday, and afternoon, locates each next activity via pointing, sign, or AAC, and uses agreed cues constructively.",
      },
    },
  },

  "aivo.life.2.compare-two-prices": {
    materials: "pairs of classroom-store price tags (in cents up to 95 cents and whole dollars up to $10), coin models, and 'Costs More' / 'Costs Less' comparison cards",
    teach:
      "When we shop at a store, comparing two price tags helps us make smart choices for our budget! Two markers might look very similar on the shelf, yet one costs 35 cents and the other costs 60 cents. To decide which price is higher and which costs less, we take our time comparing the numbers—checking the tens place first (6 tens is more than 3 tens, so 60 cents costs more than 35 cents!)—or laying out matching coin models side by side. Notice we compare two tags using the SAME money unit (cents with cents, or whole dollars with whole dollars) and check carefully whether the question asks for 'costs more' or 'costs less'!",
    guided: {
      prompt: "In the classroom store, a blue notebook costs 45 cents and a green notebook costs 25 cents. A shopper wants the lower-priced notebook that costs LESS. Which notebook should they choose?",
      choices: [
        "The green notebook priced at 25 cents",
        "The blue notebook priced at 45 cents",
        "Both notebooks cost the exact same amount",
      ],
      correct: 0,
      hint: "Compare 25 cents and 45 cents—which number needs fewer coins to pay?",
    },
    practice: {
      prompt: "At a pretend book fair, a comic book has a tag of $6 and a hardcover animal atlas has a tag of $9. Which item costs MORE?",
      choices: [
        "The $6 comic book",
        "The $9 animal atlas",
        "Neither—$6 and $9 take the same number of dollar bills",
      ],
      correct: 1,
    },
    sort: {
      prompt: "Match each pair of same-currency classroom price tags to the comparison statement that is true.",
      pairs: [
        ["18 cents vs. 32 cents", "18 cents costs less"],
        ["75 cents vs. 50 cents", "75 cents costs more"],
        ["$4 vs. $8", "$4 costs less"],
        ["$10 vs. $7", "$10 costs more"],
      ],
    },
    check: {
      prompt: "Aria compares a 29-cent sticker sheet and a 41-cent sticker sheet. She looks at the 9 in 29 and thinks 29 cents costs more than 41 cents. How can coin models help Aria check?",
      choices: [
        "Coin models prove that any tag ending in 9 is always the highest price",
        "Coin models only work for whole-dollar tags above $20",
        "Building both prices with dimes and pennies shows 41 cents needs 4 dimes (40 cents) plus 1 penny, while 29 cents needs only 2 dimes plus 9 pennies—so 41 cents costs more",
      ],
      correct: 2,
    },
    reteach:
      "Let's compare two price tags right beside our dime-and-penny tray—no rush at all! Look at 30 cents and 50 cents. Build 30 cents on the left: three dimes! Build 50 cents on the right: five dimes! Which pile has MORE coins? Five dimes—so 50 cents costs MORE, and 30 cents costs LESS! Always check whether you are hunting for the bigger pile (costs more) or the smaller pile (costs less), then point or tap your card.",
    transfer: {
      setting: "picking a snack at the school garden stand",
      prompt: "At the pretend garden stand, a bag of crunchy snap peas costs 55 cents and a cup of fresh berries costs 80 cents. If you want to save coins by picking the item that costs less, which snack should you select?",
      choices: [
        "The bag of snap peas for 55 cents",
        "The cup of fresh berries for 80 cents",
        "Wait until someone removes both price tags from the baskets",
      ],
      correct: 0,
    },
    show: {
      prompt: "Compare two classroom craft kits priced at 65 cents and 48 cents. Which statement accurately names both which costs more and why?",
      choices: [
        "48 cents costs more because 8 is bigger than 5",
        "65 cents costs more because 6 tens (60 cents) is greater than 4 tens (40 cents), so 65 cents takes more coins",
        "Both kits require the exact same coins because both are under one dollar",
      ],
      correct: 1,
      rubric: {
        what: "comparing two same-currency price tags using numerals or coin models to identify which costs more or less",
        notYet: "Chooses prices at random or compares only the ones digit without noticing the larger tens or dollar value.",
        partly: "Identifies the higher or lower price accurately for one-digit or round prices and compares two-digit prices with coin-model support.",
        yes: "Accurately compares same-currency price tags at their own pace, identifies greater and smaller amounts as asked, and indicates reasoning via numerals, coin models, pointing, or AAC.",
      },
    },
  },

  "aivo.life.2.exact-coins-purchase": {
    materials: "a practice coin tray (pennies, nickels, dimes, quarters), price tags (15 cents to 40 cents), and mock paper receipts showing item name and price paid",
    teach:
      "Shopping in our practice store has two super-important halves: paying with exact coins AND waiting for your receipt! First, read the price tag—say, 35 cents—and build that exact total starting with the biggest helpful coin: one quarter (25 cents) plus one dime (10 cents) makes 35 cents! Count your total out loud, on fingers, or on your AAC number pad before handing the coins to the clerk. Second, stay calmly at the counter for a moment while the clerk hands you your paper receipt! Checking the item name and price printed on the receipt confirms your purchase is complete and gives you a record to keep.",
    guided: {
      prompt: "A pack of star pencils in our practice store costs 30 cents. Starting with one quarter (25 cents), which second coin finishes the exact 30-cent payment?",
      choices: [
        "One copper penny (1 cent)",
        "One tiny silver dime (10 cents)",
        "One smooth-edged silver nickel (5 cents)",
      ],
      correct: 2,
      hint: "Start at 25 cents for the quarter—how many more cents do you need to land on 30 cents?",
    },
    practice: {
      prompt: "You count out one dime (10 cents), one nickel (5 cents), and two pennies (2 cents) to pay for a 17-cent bookmark in the practice store, and the clerk takes your coins. What should you do before leaving the counter?",
      choices: [
        "Wait calmly for the mock receipt and check that it shows the bookmark and 17 cents",
        "Walk away immediately and leave the bookmark and receipt behind",
        "Drop three extra quarters into the cash drawer without counting",
      ],
      correct: 0,
    },
    sort: {
      prompt: "Match each practice-store price tag to an exact U.S. coin combination that pays for it.",
      pairs: [
        ["15 cents eraser", "1 dime + 1 nickel"],
        ["26 cents sticker strip", "1 quarter + 1 penny"],
        ["35 cents mini ruler", "1 quarter + 1 dime"],
        ["22 cents pencil topper", "2 dimes + 2 pennies"],
      ],
    },
    check: {
      prompt: "Devon buys a 35-cent notebook with one quarter and one dime, receives his mock paper receipt, and notices the receipt lists 'Notebook — 35 cents'. What does that receipt record prove?",
      choices: [
        "That Devon still owes the store 35 more cents",
        "That Devon paid 35 cents for the notebook and completed his purchase",
        "That Devon must return the notebook before leaving the room",
      ],
      correct: 1,
    },
    reteach:
      "Let's practice building exact coin totals from biggest coin to smallest coin! Suppose our tag says 16 cents. Can we use a quarter (25)? Too big! Try a dime (10)—yes! Put down 1 dime: 10. Try a nickel (5): 10 plus 5 makes 15! Add 1 penny: 16 cents exact! Now hand the coins over, pause right at the counter for the receipt slip, and tap the printed '16 cents' line to confirm!",
    transfer: {
      setting: "buying a seed packet at the class garden shop",
      prompt: "At the pretend class garden shop, a sunflower seed packet costs 40 cents. You look in your coin tray and pick one quarter (25 cents), one dime (10 cents), and one nickel (5 cents). Does your coin set make 40 cents, and what comes right after handing it to the clerk?",
      choices: [
        "No—those coins only add up to 20 cents",
        "Yes—those coins equal 40 cents, and you should rush out without waiting for the clerk",
        "Yes—25 + 10 + 5 equals 40 cents, and next you wait for and check your mock receipt",
      ],
      correct: 2,
    },
    show: {
      prompt: "A classroom-store glue stick costs 27 cents. Choose the exact coin payment AND the matching receipt-check step.",
      choices: [
        "Pay 1 quarter and 2 pennies (27 cents), wait for the mock receipt, and point or use AAC to confirm 'Glue Stick — 27 cents' on the slip",
        "Pay 2 dimes and 2 pennies (22 cents) and toss the receipt in the trash without looking",
        "Pay 1 nickel and 2 pennies (7 cents) and ask for three receipts instead",
      ],
      correct: 0,
      rubric: {
        what: "assembling an exact U.S. coin payment for a store price, waiting for a mock receipt, and confirming the purchase record",
        notYet: "Offers a coin total that does not match the price tag or leaves the counter without waiting for and checking the mock receipt.",
        partly: "Builds the exact coin combination accurately and checks the mock receipt after one reminder to wait at the counter.",
        yes: "Independently assembles exact U.S. coins for the stated price, completes the exchange, waits for the mock receipt, and confirms the item or amount via pointing, sign, or AAC.",
      },
    },
  },

  "aivo.life.2.know-emergency-number": {
    materials: "a fictional backpack contact card (Caregiver Jordan Rivera, 555-0142), a pretend AAC contact button, and an offline toy keypad",
    teach:
      "Keeping a trusted caregiver's phone number easy to reach is a smart safety superpower—and you do NOT have to memorize all ten digits in your head! Families use safe backup tools so you can always present the number when a designated helper needs to call home: a laminated ID card tucked inside a zippered backpack pocket, a luggage-style contact tag inside your jacket, or a saved 'Call Caregiver' button on your AAC device. In class, we practice finding and entering a FICTIONAL phone number (like 555-0142) on an offline keypad so our real family phone numbers stay completely private!",
    guided: {
      prompt: "In a role-play at the school office, our fictional character's caregiver Jordan Rivera can be reached at 555-0142, printed on the laminated practice card inside the backpack pouch. The office helper asks how to reach Jordan. What is the easiest accurate way to share it?",
      choices: [
        "Try to guess seven random numbers from memory",
        "Open the zippered pouch, locate the fictional contact card or AAC record, and show or read 555-0142 accurately",
        "Shout your real family's private phone number to the whole hallway",
      ],
      correct: 1,
      hint: "Where does our safety plan keep the contact number so you never have to guess?",
    },
    practice: {
      prompt: "During our classroom safety lesson, why do we practice typing a fictional number like 555-0142 instead of posting everyone's real family phone numbers on the classroom board?",
      choices: [
        "Because real phone numbers cannot be typed on paper keypads",
        "Because second-graders never have caregivers with phones",
        "Because real caregiver phone numbers are private details that should not be publicly disclosed in class",
      ],
      correct: 2,
    },
    sort: {
      prompt: "Match each safety-plan tool or rule to how it keeps caregiver contact information reachable and private.",
      pairs: [
        ["Laminated contact card inside backpack pouch", "Keeps the number hidden from passersby yet easy to show a helper"],
        ["AAC 'My Caregiver Contact' page", "Lets you display or speak the contact number without memorizing"],
        ["Offline practice keypad with fictional 555-0142", "Builds accurate number-entry skills safely in class"],
        ["Keeping real number off the outside of your bag", "Protects family privacy in public places"],
      ],
    },
    check: {
      prompt: "Sam gets worried because he keeps mixing up the last two digits of his caregiver's phone number when he tries to say it from memory. What reassuring safety-plan solution works best for Sam?",
      choices: [
        "Keep a caregiver contact card in a private backpack pocket or saved in his AAC/device record so he can show or copy it accurately anytime",
        "Stop going on school field trips until he memorizes ten phone numbers",
        "Write his real family phone number across the front of his t-shirt in bold marker",
      ],
      correct: 0,
    },
    reteach:
      "Let's rehearse our Find-and-Show routine with our fictional practice card: Jordan Rivera, 555-0142! Step 1: Know where your card or AAC contact button lives—inside the safe pocket, never dangling out for strangers. Step 2: When a designated helper asks to call your caregiver, pull out the card or open the AAC page. Step 3: Hold it clearly or enter each digit calmly left to right: 5-5-5-0-1-4-2, checking each number against the card!",
    transfer: {
      setting: "checking a practice camp emergency form",
      prompt: "At a pretend day-camp check-in table, the camp director asks our fictional camper to verify Caregiver Jordan Rivera's contact number on an offline tablet keypad. Looking at the practice ID card reading 555-0142, which entry matches accurately?",
      choices: [
        "555-0124",
        "555-0142",
        "555-1042",
      ],
      correct: 1,
    },
    show: {
      prompt: "In a safe role-play, a designated school-office helper needs to reach fictional caregiver Alex Patel (555-0198). Which action demonstrates keeping and presenting a caregiver contact safely?",
      choices: [
        "Post your real home phone number on the gym bulletin board for everyone to see",
        "Guess a random phone number out loud rather than checking the contact card",
        "Locate the fictional contact card or AAC contact record, show it clearly or enter 555-0198 accurately on the offline keypad, and tuck the card safely back away",
      ],
      correct: 2,
      rubric: {
        what: "locating and accurately presenting or entering a fictional caregiver phone number from an ID card or AAC/device record while protecting real privacy",
        notYet: "Guesses digits inaccurately without using the contact card/AAC tool or proposes displaying real phone numbers publicly.",
        partly: "Locates the fictional contact card or AAC record with one prompt and enters or presents the digits accurately.",
        yes: "Independently locates the fictional caregiver number on an ID card or AAC/device record and presents or enters it accurately without requiring memorization or real-number disclosure.",
      },
    },
  },

  "aivo.life.2.playground-rules": {
    materials: "a playground map board with posted rule signs (slide, swings, accessible ramp and adaptive swing, climbing area), hazard cards (broken glass, puddle, loose strap), and an adult-helper card",
    teach:
      "Recess is the best when everybody can play safely and comfortably—whether you love climbing, swinging in a regular or adaptive swing, rolling up the transfer ramp, or racing down the slide! Checking the posted playground rules before joining an activity keeps collisions away: go down slides feet-first one at a time and clear the bottom landing right away; stay outside the swing safety border so swinging feet never bump you; and check that straps or ramps feel secure. And if you ever spot a hazard—like broken glass near the mulch, a loose harness buckle, or a slick icy patch—stay back and report it immediately to a playground adult using your voice, sign, or AAC! Playground adults and helpful reminders are ALWAYS part of keeping recess safe.",
    guided: {
      prompt: "Before climbing up to the slide, you notice a puddle of spilled soapy water and a piece of shiny broken glass sitting right at the bottom landing mat. What is your safest choice?",
      choices: [
        "Stay back from the slide and alert a playground adult right away using voice, sign, or AAC",
        "Pick up the sharp broken glass with your bare fingers to throw it away",
        "Slide down quickly and jump right over the glass at the bottom",
      ],
      correct: 0,
      hint: "Sharp hazards belong to adults with safe cleanup tools—how do you keep yourself and classmates protected?",
    },
    practice: {
      prompt: "You want to walk or roll past the swing set to reach the accessible sandbox on the other side. What rule keeps everyone safe near moving swings?",
      choices: [
        "Cut directly across right in front of classmates pumping high on the swings",
        "Travel wide around the outside border of the swing zone, clear of moving feet and frames",
        "Stand right behind an occupied adaptive swing to give an unexpected surprise push",
      ],
      correct: 1,
    },
    sort: {
      prompt: "Match each playground zone or hazard picture to the safe rule that fits it.",
      pairs: [
        ["Slide chute and bottom mat", "Go feet-first one at a time and move clear at the bottom"],
        ["Swing set and adaptive swing zone", "Give wide space outside the swinging path"],
        ["Wheelchair ramp and transfer deck", "Keep the walkway clear so everyone can roll safely"],
        ["Loose buckle or sharp glass on the ground", "Pause play and report the hazard to a playground adult"],
      ],
    },
    check: {
      prompt: "During recess, Liam's teacher gives him a friendly visual reminder card showing 'Clear the slide bottom' when he pauses to chat right at the end of the chute. Why are playground adults and reminders helpful during recess?",
      choices: [
        "Because reminders mean Liam is never allowed to use the slide again",
        "Because slides are only open when no teachers are watching the yard",
        "Because active adult supervision and helpful cues keep everyone safe while children practice equipment rules",
      ],
      correct: 2,
    },
    reteach:
      "Let's do a quick three-part Playground Scan on our map board before joining any game! Scan 1, SIGN: what is the posted rule here—one at a time, feet-first, wide border around swings? Scan 2, SPACE: is the ramp, landing mat, or swing path clear for every mover? Scan 3, SAFE GROUND: any glass, broken chains, or unfastened adaptive straps? If anything looks broken or risky, freeze and tap 'Tell Adult' on your AAC or wave to the recess monitor!",
    transfer: {
      setting: "playing at a neighborhood park on Saturday",
      prompt: "At a new neighborhood park, you check the accessible high-back adaptive swing and notice one side latch looks bent and will not click shut. What should you do before anyone climbs in?",
      choices: [
        "Step back and tell your caregiver or park staff about the broken latch so nobody uses it until it is repaired",
        "Sit in the swing without clicking the latch because you promise to hold on tightly",
        "Try to hammer the metal latch straight using a rock from the mulch",
      ],
      correct: 0,
    },
    show: {
      prompt: "Look at the recess picture card showing: (1) a child waiting until the slide bottom is clear, (2) a classmate rolling freely up a clear ramp, and (3) a sharp rusted bolt sticking out near the climbing bars. Which pair of actions shows safe playground habits?",
      choices: [
        "Climb right over the rusted bolt and block the wheelchair ramp with jackets",
        "Follow the clear-landing and clear-ramp rules for safe play, and report the rusted bolt to a playground adult via speech, sign, or AAC",
        "Slide down head-first behind another child and hide the rusted bolt under woodchips",
      ],
      correct: 1,
      rubric: {
        what: "applying posted playground equipment rules, choosing accessible safe play uses, and reporting depicted hazards to an adult",
        notYet: "Chooses unsafe equipment uses (such as crossing active swings or handling sharp hazards) without signaling an adult.",
        partly: "Applies posted equipment rules on familiar structures and reports a hazard after one visual cue.",
        yes: "Accurately applies posted equipment rules including accessible spaces, selects safe play choices, and reports depicted hazards via speech, sign, or AAC while keeping supervision plans intact.",
      },
    },
  },

  "aivo.life.2.practice-911-call": {
    materials: "a paper or offline practice phone keypad (not connected to any phone line), emergency vs. non-emergency picture cards, and a 'Where / What / Who' AAC script strip",
    teach:
      "Calling 911 in the United States brings firefighters, paramedics, or police right away when there is a real emergency—like a fire, someone hurt badly or unable to wake up, or a dangerous situation where no trusted adult can help. Rule number one for learning: we ONLY rehearse on an offline paper or toy simulator with NO dialing ability—NEVER dial real 911 to practice! On our offline practice keypad, we tap 9-1-1, then give three clear facts using voice, AAC symbols, or an accessible text channel: WHERE the emergency is, WHAT happened, and WHO is calling. Finally, we listen carefully and stay on the line until the call-taker tells us it is okay to hang up!",
    guided: {
      prompt: "Which of these situations is a real 911 emergency where an adult or child should call 911 (not just ask a caregiver for everyday help)?",
      choices: [
        "You cannot find your favorite purple sock before school",
        "Your toy robot ran out of batteries during recess",
        "Smoke and flames are coming from the kitchen toaster and no adult can put it out safely",
      ],
      correct: 2,
      hint: "Real 911 emergencies involve immediate danger like fire, serious injury, or someone who will not wake up.",
    },
    practice: {
      prompt: "You want to practice tapping 9-1-1 and saying your Where-What-Who script after school. Which tool is safe for rehearsing without placing a real call?",
      choices: [
        "A laminated paper keypad or offline practice simulator that has no phone connection",
        "Your caregiver's real unlocked smartphone so you can hear it ring once",
        "The classroom wall phone while the teacher steps into the hall",
      ],
      correct: 0,
    },
    sort: {
      prompt: "Sort each picture card into Real 911 Emergency or Everyday Problem (Not 911).",
      pairs: [
        ["Smoke and fire inside a house", "Real 911 Emergency"],
        ["Caregiver fell down and will not wake up", "Real 911 Emergency"],
        ["Lost pencil case or broken crayon", "Everyday Problem (Not 911)"],
        ["Argument over whose turn is next on a board game", "Everyday Problem (Not 911)"],
      ],
    },
    check: {
      prompt: "During an offline simulator role-play, Maya taps 9-1-1, gives her fictional address and says 'My granddad fell and will not wake up,' and immediately hangs up before the pretend call-taker finishes speaking. What important closing rule did Maya forget?",
      choices: [
        "She forgot to dial 9-1-1 five more times afterward",
        "She should stay on the line and follow the call-taker's directions until the call-taker says it is okay to hang up",
        "She should hang up before saying where the emergency is",
      ],
      correct: 1,
    },
    reteach:
      "Let's rehearse safely on our paper keypad—remember, paper never dials real 911! Tap 9, 1, 1. Now touch our three bright script boxes from left to right! Box 1, WHERE: show or say the fictional address (like 210 Pine Road). Box 2, WHAT: show or say the problem (fire, someone hurt, will not wake up). Box 3, WHO: show or say your name! Then keep the pretend phone right by your ear or screen until the call-taker says, 'Helpers are here—you may hang up now.'",
    transfer: {
      setting: "rehearsing with an offline home safety sheet",
      prompt: "During a family safety drill using a printed cardboard keypad, the pretend call-taker asks, 'What is the address of your emergency?' Why is sharing WHERE first so important?",
      choices: [
        "Because call-takers like collecting street names for a school project",
        "Because you can hang up immediately once you name the town",
        "Because emergency helpers can start driving to the right location right away even if the call drops",
      ],
      correct: 2,
    },
    show: {
      prompt: "On our offline, disconnected simulator, rehearse reporting a pretend kitchen fire for fictional caller Leo Park at 305 Maple Lane. Which full rehearsal includes every essential step?",
      choices: [
        "Tap 9-1-1 on the offline simulator, report Where (305 Maple Lane), What (fire in the kitchen), and Who (Leo Park) via speech, symbols, or AAC, and stay on the line following the call-taker's next cue",
        "Test 9-1-1 on a real working cell phone just to be sure the buttons beep",
        "Tap 1-2-3 on the simulator, say only your favorite snack, and hang up immediately",
      ],
      correct: 0,
      rubric: {
        what: "rehearsing a 911 call safely on an offline simulator by selecting 911, giving where/what/who clearly, and following call-taker cues",
        notYet: "Suggests practicing on a live phone, confuses minor everyday issues with 911 emergencies, or omits where/what/who details.",
        partly: "Uses the offline simulator to select 911 and shares two of the three details (where/what/who), adding the third and staying on the line after one cue.",
        yes: "Safely rehearses on an offline simulator, distinguishes real emergencies, communicates where, what happened, and who is calling via speech, symbols, or accessible channel, and stays on the line for call-taker cues.",
      },
    },
  },

  "aivo.life.2.ask-when-unclear": {
    materials: "'Please repeat', 'Show me a picture', and 'Can you model step one?' self-advocacy cards, plus classroom craft supplies",
    teach:
      "Even grown-ups miss directions sometimes when a room gets noisy or someone talks fast! Guessing in the dark when directions sound fuzzy can feel frustrating—so one of your strongest Grade 2 self-advocacy tools is asking for a usable explanation right away! You get to choose the exact kind of help that works best for your brain: ask someone to repeat it slower, ask to see a picture or written step card, or ask them to demonstrate step one while you watch—using your voice, sign, text, or AAC card. Once the direction is clear, check step one and begin with confidence!",
    guided: {
      prompt: "Your art teacher gives a long, fast spoken direction: 'Fold the blue square twice, notch the folded edge, and glue it on the yellow strip,' while a hallway bell rings loudly. You did not catch the first step. What is the smartest self-advocacy move?",
      choices: [
        "Cut the blue square into tiny random confetti and hope that was right",
        "Raise your hand or show your AAC card asking, 'Can you please repeat step one or show me how to fold it?'",
        "Put your head down on the desk and hide the paper underneath your chair",
      ],
      correct: 1,
      hint: "What clear request helps you actually see or hear step one instead of guessing?",
    },
    practice: {
      prompt: "A classmate explains a new tabletop card game using only fast spoken words, and you learn much better by watching an example. Which request asks for directions in a way that actually works for you?",
      choices: [
        "Say 'I got it!' even though you feel completely confused",
        "Sweep all the game cards off the table onto the floor",
        "Say, sign, or tap on AAC: 'Can you show me one practice turn so I can see how it works?'",
      ],
      correct: 2,
    },
    sort: {
      prompt: "Match each unclear-direction moment to the self-advocacy request that makes the instruction usable.",
      pairs: [
        ["Hallway noise drowned out the speaker's voice", "Ask: 'Could you please repeat that slower?'"],
        ["Too many spoken steps came all at once", "Ask: 'Can I see a picture checklist or step one first?'"],
        ["Words alone do not show how to fold the paper", "Ask: 'Can you demonstrate how to start?'"],
        ["Teacher just modeled step one clearly", "Identify step one and start with confidence"],
      ],
    },
    check: {
      prompt: "During science lab, Priya's partner says, 'Put the thing in the dish over there.' Priya taps her AAC button 'Which object and which dish? Please point.' Then her partner points to the magnifying glass and the green tray. What happened because Priya asked?",
      choices: [
        "She turned a fuzzy direction into a crystal-clear first action instead of guessing",
        "She interrupted science lab for no reason",
        "She showed she should never do science partners again",
      ],
      correct: 0,
    },
    reteach:
      "Keep our three Clarity Superpower cards right at your fingertips! Card 1: 'Say it again slower, please.' Card 2: 'Show me a picture or write step one.' Card 3: 'Show me with your hands once.' Whenever a direction sounds blurry like fog, hold up or tap the card that clears the fog! Asking for directions another way is never annoying—it is how smart learners do great work.",
    transfer: {
      setting: "joining a craft table at the public library",
      prompt: "At a Saturday library craft table, the volunteer says, 'Assemble your bookmark using the stuff on the left.' You see yarn, tape, stickers, and hole punchers and aren't sure what goes first. What should you ask?",
      choices: [
        "Tape all the yarn, stickers, and hole punchers together into a ball",
        "Ask via voice, sign, or AAC: 'Could you show me an example bookmark or step one?'",
        "Leave the library immediately without trying the craft",
      ],
      correct: 1,
    },
    show: {
      prompt: "A teacher gives a harmlessly unclear direction: 'Take your folder and set up the station by the window.' Which two-part response demonstrates requesting a usable explanation and acting on it?",
      choices: [
        "Guess wildly and move every chair in the classroom over by the window",
        "Sit silently for twenty minutes hoping someone notices you have not started",
        "Use speech, sign, text, or AAC to ask for the specific first step or a demonstration, then identify and begin that clarified first action",
      ],
      correct: 2,
      rubric: {
        what: "requesting repetition, a visual, or a demonstration when directions are unclear and then identifying the clarified first action",
        notYet: "Guesses randomly at ambiguous directions or sits stalled without signaling that clarification is needed.",
        partly: "Signals confusion when prompted and begins the clarified step after the adult suggests showing a picture.",
        yes: "Independently uses speech, sign, text, or AAC to ask for repetition, a picture, or a demonstration when directions are unclear, then identifies the clarified first action.",
      },
    },
  },

  "aivo.life.2.decline-unwanted-help": {
    materials: "self-advocacy script cards ('I can do this part', 'No help right now', 'Help with this step please') and everyday classroom props (jacket, lunch container, art folder)",
    teach:
      "You are the boss of your own learning and your own body! Sometimes a kind classmate or adult rushes in to zip your jacket, push your wheelchair without asking, or snap open your lunchbox when you wanted to try it yourself. You ALWAYS have the right to decline unwanted help clearly and firmly—using words, a stop gesture, sign, or AAC like 'Stop, I can do this' or 'No help right now.' You do NOT have to put on an extra-sweet smile or fancy polite speech for your 'no' to be respected! Even better, you can stay completely in charge by naming which part you will do yourself and asking for help ONLY on the exact step you still want support with.",
    guided: {
      prompt: "You are lining up your art papers neatly into your folder, and a classmate reaches over to grab the papers and stuff them in for you. You want to put them in yourself. What is a clear, firm self-advocacy response?",
      choices: [
        "Say, sign, or tap on AAC: 'No thanks, I can put my papers in myself'",
        "Let the classmate take over your whole folder even though you wanted to do it",
        "Throw the folder across the classroom without telling them what you want",
      ],
      correct: 0,
      hint: "Choose a clear boundary that tells your classmate to pause and shows the part you want to do yourself.",
    },
    practice: {
      prompt: "You want to zip up your own winter coat, yet the very bottom metal pin feels tricky to hook. How can you stay in control of the help you receive?",
      choices: [
        "Stay silent and stand at the door until recess ends",
        "Tell or tap on AAC: 'Please start the bottom pin only—then I will zip it up myself!'",
        "Let an adult dress you completely from head to toe even though you love zipping",
      ],
      correct: 1,
    },
    sort: {
      prompt: "Match each self-advocacy situation to the boundary message that keeps the learner in control.",
      pairs: [
        ["Someone grabs your wheelchair handles without asking", "Firm clear stop: 'Stop—do not push my chair without asking'"],
        ["Classmate offers to carry your light notebook you can carry", "'No help right now—I've got my notebook'"],
        ["Lunch container lid is stuck tightly, though you want to unpack the rest", "'Please loosen this lid; I can unpack the rest myself'"],
        ["You try a tricky step and decide you want support now", "'Help with this step please'"],
      ],
    },
    check: {
      prompt: "When a helper reaches out to tie Riley's adaptive shoe strap without asking, Riley holds up a firm stop palm and taps 'No — my turn' on her AAC device without adding 'pretty please.' Did Riley advocate safely and clearly?",
      choices: [
        "No—refusals only count if a child smiles brightly and says 'pretty please'",
        "No—children are never allowed to decline help from helpers",
        "Yes—Riley gave a clear, safe, firm boundary showing she wanted to do that part herself",
      ],
      correct: 2,
    },
    reteach:
      "Think of help like a two-button remote control that YOU hold! Button 1 is 'MY PART': say, sign, or tap 'No help right now, I can do this part.' Button 2 is 'YOUR PART' (only if you want it!): 'Please hold the bottom while I zip.' A firm, plain 'No, I've got it' is completely respectful and safe—you never have to shrink your boundary just to sound extra sweet. You decide what you do and what help you invite!",
    transfer: {
      setting: "opening snack containers at the lunch table",
      prompt: "At the cafeteria table, a friendly lunch monitor reaches for your banana to peel it all the way down, when you only needed the very top stem cracked open so you could peel the rest yourself. What keeps you in charge?",
      choices: [
        "Say, sign, or tap on AAC: 'Just start the top tip please—I want to peel the rest myself'",
        "Push the banana onto the floor so nobody can peel it",
        "Say nothing and watch them peel the whole banana for you",
      ],
      correct: 0,
    },
    show: {
      prompt: "During a backpack-packing role-play, a peer tries to pack your whole bag for you. You want to put your folder and water bottle in yourself, yet you would like the peer to hold the backpack upright while you slide the folder in. Which response keeps full control of assistance?",
      choices: [
        "Hand over your whole backpack and let the peer pack everything",
        "Firmly decline the full takeover ('No, I am packing my bag'), show the part you are doing, and specify the exact help you want ('Please just hold the bag open for me')",
        "Walk away without your folder because refusing help feels awkward",
      ],
      correct: 1,
      rubric: {
        what: "declining unwanted assistance clearly through a chosen mode, naming the part the learner will do or direct, and requesting only desired help",
        notYet: "Passively yields the entire task despite wanting to participate or responds without communicating what part they want to do.",
        partly: "Declines an unwanted offer with one coaching cue and identifies their own part when offered script cards.",
        yes: "Independently declines unnecessary help firmly via speech, gesture, sign, or AAC, identifies the part they will do or direct, and specifies any help still wanted.",
      },
    },
  },

  "aivo.life.2.name-own-strengths": {
    materials: "a personal work-sample folder, 'Two Things I Do Well' star cards, a 'One Thing I Am Practicing' goal card, and an AAC symbol board",
    teach:
      "Knowing what you are great at—AND choosing what you want to grow next—helps you speak up for yourself at school and at home! Everybody has real strengths backed up by real actions: maybe you draw detailed comics, remember neighborhood map symbols, build tall steady block towers, or check on classmates kindly. And everybody has exciting next goals they are practicing right now—like learning to make a no-heat snack cleanly, reading chapter books with audio, or finding new words faster on an AAC board. Your practice goal belongs to YOU—it should be something meaningful you want to grow, never a label someone else forces onto you!",
    guided: {
      prompt: "Maya looks inside her work-sample folder and sees a neat Lego bridge photo, a thank-you note from a partner she helped, and a half-finished shoelace practice card she wants to master. Which statement clearly names TWO strengths and ONE practice goal?",
      choices: [
        "I am bad at everything except sitting quietly",
        "I am practicing breathing, blinking, and standing up",
        "Two things I do well are building sturdy bridges and helping classmates; one thing I am practicing is securing my shoe closures",
      ],
      correct: 2,
      hint: "Count the pieces in Maya's plan: two concrete strengths from her folder plus one skill she is working on next.",
    },
    practice: {
      prompt: "Noah wants to pick one practice goal for his personal goal card. He loves cooking with his dad and wants to practice pouring milk from a small pitcher without drips. Is that a valid learner-chosen practice goal?",
      choices: [
        "Yes—picking a real-life skill that Noah cares about growing is an awesome, meaningful practice goal",
        "No—only goals picked by an adult about things a student dislikes count as real goals",
        "No—goals are only allowed to be about memorizing spelling lists",
      ],
      correct: 0,
    },
    sort: {
      prompt: "Sort each personal example from a student's work folder into A Strength Supported by Evidence or A Next Practice Goal.",
      pairs: [
        ["Neat neighborhood map where all 4 symbols matched", "Strength supported by evidence"],
        ["Friendly drawing made for a new classmate", "Strength supported by evidence"],
        ["Wanting to try ordering a muffin at a bakery counter", "Next practice goal"],
        ["Working toward counting exact coins for 40-cent items", "Next practice goal"],
      ],
    },
    check: {
      prompt: "Zoe taps two star cards on her AAC board ('Good at animal facts' and 'Good at sorting science photos') and adds one goal card ('Practicing packing my lunchbox with my checklist'). Why is pairing real work examples with her strengths helpful?",
      choices: [
        "Because work examples prove she never needs to learn anything new again",
        "Because real work examples remind Zoe and her team of concrete ways she already shines",
        "Because students may only have one strength per school year",
      ],
      correct: 1,
    },
    reteach:
      "Let's fill out our '2 Stars and a Grow' board using real artifacts from your folder! Star 1: point to one thing you did well—like matching coins or drawing comics! Star 2: point to a second thing you do well—like sharing turns kindly or building patterns! Now our Grow card: pick ONE exciting skill YOU want to practice next—like making a snack, finding library signs, or trying a bigger puzzle. Two proud stars, one chosen grow!",
    transfer: {
      setting: "sharing at a family-teacher goal meeting",
      prompt: "Before a family-teacher meeting, your teacher invites you to share your own voice using pictures, text, or AAC. Which card set helps adults understand both your strengths and your own chosen next step?",
      choices: [
        "A blank sheet because only grown-ups talk at meetings",
        "A list of five mistakes from last semester with zero strengths listed",
        "Two star cards showing strengths you are proud of from your work plus one goal card naming what you want to practice next",
      ],
      correct: 2,
    },
    show: {
      prompt: "Using your work folder or AAC symbol board, put together a complete 'Two Strengths and One Goal' profile. Which choice includes two evidence-backed strengths and one learner-chosen practice goal?",
      choices: [
        "Strengths: reading community signs accurately and creating detailed nature drawings; Goal: practicing spreading sunbutter smoothly for afternoon snack",
        "Strength: liking recess; Goal: having no strengths at all",
        "Strengths: doing nothing wrong ever; Goal: letting adults choose everything without sharing my ideas",
      ],
      correct: 0,
      rubric: {
        what: "recognizing and communicating two evidence-supported personal strengths and one learner-chosen practice goal",
        notYet: "Lists only perceived flaws or selects fewer than two strengths without identifying a meaningful practice goal.",
        partly: "Identifies two strengths or one goal independently and completes the full two-strengths-plus-one-goal set after viewing work-sample prompts.",
        yes: "Independently selects and communicates two personal strengths supported by learner-chosen work or actions plus one learner-chosen practice goal via picture, sign, AAC, or text.",
      },
    },
  },
};



