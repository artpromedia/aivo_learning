/**
 * K lesson sources — social studies, part 1 of 3 (k12w1-social-studies-k-8 and c3-social-studies-k2, Chrono).
 * Civics, economics, geography, history, inquiry and personal-finance skills, authored per skill
 * against the catalogue evidence statements; see ../README.md. Parts 2 and 3 are sibling files.
 */
export const lessons = {
  "aivo.social-studies.k.celebration-match": {
    materials: "four celebration photo cards (birthday cake, lantern night, a parade, a harvest meal) and four what-people-do cards",
    teach:
      "Special days have special things people do. Look at this photo: a birthday cake with little candles on top. On a birthday, people light the candles, sing, and the birthday person blows them out. So the birthday photo goes with the blowing-out-candles card. Here is another photo: a night street glowing with paper lanterns. On lantern night, people carry lanterns and walk together. That photo goes with the carrying-lanterns card. Every special day gets one card that shows what people do. Your family and our class have special days too, and each one has its own special thing to do.",
    guided: {
      prompt: "Here is the photo of the parade with music and big flags waving. Which card shows one thing people do at a parade?",
      choices: ["Blow out candles on a cake", "Wave flags and march down the street", "Plant seeds in the garden"],
      correct: 1,
      hint: "Look at what the people in the parade photo are holding up high.",
    },
    practice: {
      prompt: "This photo shows a long table full of food with a family sitting all around it for a harvest meal. Which card goes with it?",
      choices: ["Sharing a big meal together", "Carrying lanterns in the dark", "Opening the door for the mail"],
      correct: 0,
    },
    sort: {
      prompt: "Match each special-day photo to one thing people do on that day.",
      pairs: [
        ["Birthday cake photo", "Blow out the candles"],
        ["Lantern night photo", "Carry glowing lanterns"],
        ["Parade photo", "Wave flags"],
        ["Harvest meal photo", "Share food at a long table"],
      ],
    },
    check: {
      prompt: "A friend holds up the lantern night photo and asks what people do on that night. Which card should you hand them?",
      choices: ["Wave flags down the street", "Blow out birthday candles", "Carry glowing lanterns"],
      correct: 2,
    },
    reteach:
      "Let's be the people in the photo. Hold the birthday photo and pretend to take a deep breath and blow out the candles. Whoosh. That is the birthday thing to do. Now hold the lantern photo and pretend to lift a lantern and walk slowly. That is the lantern night thing to do. Now the parade photo: lift your arm and wave a flag. Each photo gets one pretend move, and the card with that move is its match. Now you pick up the harvest meal photo and show me its move.",
    transfer: {
      setting: "at a family table",
      prompt: "Think about a special day your own family or our class has. Which of these shows something a family or class might do on their special day?",
      choices: ["Light candles or share a special meal together", "Take a spelling test", "Wait quietly in line for the bus"],
      correct: 0,
    },
    show: {
      prompt: "Here are the birthday, parade and lantern photos mixed up with their three what-people-do cards. Put each photo with its card. Then show me one thing your family or our class does on a special day. Which pair is a correct match?",
      choices: ["Parade photo with the blowing-out-candles card", "Lantern night photo with the carrying-lanterns card", "Birthday photo with the waving-flags card"],
      correct: 1,
      rubric: {
        what: "matched each familiar celebration photo to one thing people do on that day and showed one thing their own family or class does on a special day",
        notYet: "Puts cards next to photos without looking at what the people in them are doing, or does not offer a family or class example.",
        partly: "Matches two of three photos on their own and gives a family or class example only after the adult offers one first.",
        yes: "Matches every photo to its card and tells or acts out one thing their own family or class does on a special day without prompting.",
      },
    },
  },
  "aivo.social-studies.k.classroom-map-cards": {
    materials: "a large drawn map of our classroom, picture cards of the door, the rug and the cubbies, and a you-are-here sticker",
    teach:
      "A map is a picture of a place seen from above, like a bird flying over our room. Look at this map of our classroom. This long rectangle by the edge is the door, because the real door is on the wall by the hallway. This big square in the middle is the rug, because the real rug is in the middle of the room. These little boxes in a row are the cubbies, because the real cubbies line up along that wall. When I hold the door card, I look at the real door, find that wall on the map, and set the card on the rectangle. Then I stand on the rug and point to the big square, because that is where I am on the map.",
    guided: {
      prompt: "Here is the door picture card. Look at where the real door is in our room. Where does the door card go on the map?",
      choices: ["On the long rectangle by the edge of the map, near the hallway side", "In the middle of the map on the big square", "On the row of little boxes along the wall"],
      correct: 0,
      hint: "Turn and look at the real door. Which wall is it on? Find that wall on the map.",
    },
    practice: {
      prompt: "Now you are holding the cubbies card. The real cubbies are the row along the side wall where our backpacks hang. Which spot on the map is theirs?",
      choices: ["The big square in the middle", "The row of little boxes along the side wall", "The rectangle by the hallway"],
      correct: 1,
    },
    sort: {
      prompt: "Match each classroom picture card to its spot on our map.",
      pairs: [
        ["Door card", "Rectangle by the hallway edge"],
        ["Rug card", "Big square in the middle"],
        ["Cubbies card", "Row of little boxes along the wall"],
      ],
    },
    check: {
      prompt: "Stand on the rug right now. Look at the map. Which spot on the map shows where you are standing?",
      choices: ["The row of little boxes", "The rectangle by the hallway", "The big square in the middle"],
      correct: 2,
    },
    reteach:
      "Let's walk the map with our feet. Hold the door card and walk to the real door. Touch it. Now walk back to the map and touch the rectangle on the same side as the door. Set the card down there. Hold the rug card and go sit on the real rug. Look around: the door is that way, the cubbies are that way. Come back and touch the big square in the middle. Set the card down. The map is just our room made tiny. Now you carry the cubbies card to the real cubbies, then put it on the map.",
    transfer: {
      setting: "in the lunchroom",
      prompt: "Here is a simple map of the lunchroom with the tray line drawn along one wall, long tables in the middle, and the trash cans by the exit. You are holding the long-tables card. Where does it go?",
      choices: ["By the exit next to the trash cans", "Along the wall where the tray line is", "In the middle where the rows of tables are drawn"],
      correct: 2,
    },
    show: {
      prompt: "Place the door, rug and cubbies cards on our classroom map. Then walk to the cubbies, stop, and point to where you are on the map. Which answer shows the cards placed correctly?",
      choices: ["Door on the hallway rectangle, rug on the middle square, cubbies on the row of boxes", "Door on the middle square, rug on the row of boxes, cubbies on the hallway rectangle", "All three cards stacked on the middle square"],
      correct: 0,
      rubric: {
        what: "placed the door, rug and cubbies cards on their map spots and pointed to their own standing place on the map",
        notYet: "Sets cards on the map without looking at the real room, and points anywhere when asked where they are standing.",
        partly: "Places two cards correctly and finds their own spot after the adult says look at what is beside you.",
        yes: "Places all three cards on the right spots by checking the real room, and points to their own place on the map on their own.",
      },
    },
  },
  "aivo.social-studies.k.count-tokens-to-buy": {
    materials: "a class-store tray with a sticker, a crayon and a bouncy ball, price tags showing one, two and three dots, and a cup of tokens",
    teach:
      "In our class store, every item has a price tag with dots. The dots tell how many tokens you pay. Look at this sticker: its tag has one dot, so it costs one token. I count one token into my hand and set it on the counter. Here is the crayon: two dots, so I count one, two tokens and put both down. The bouncy ball has three dots, so I count one, two, three tokens. More dots means more tokens. The ball with three dots costs more than the sticker with one dot, so I need a bigger pile of tokens to buy it.",
    guided: {
      prompt: "You want to buy the crayon. Its price tag shows two dots. How many tokens do you count out and set on the counter?",
      choices: ["One token", "Two tokens", "Three tokens"],
      correct: 1,
      hint: "Touch each dot on the tag and put one token down for every dot you touch.",
    },
    practice: {
      prompt: "Now you want the bouncy ball, and its tag shows three dots. Which pile of tokens pays the posted price?",
      choices: ["A pile of two tokens", "A pile of one token", "A pile of three tokens"],
      correct: 2,
    },
    sort: {
      prompt: "Match each price tag to the pile of tokens that pays for it.",
      pairs: [
        ["Tag with one dot", "One token"],
        ["Tag with two dots", "Two tokens"],
        ["Tag with three dots", "Three tokens"],
      ],
    },
    check: {
      prompt: "The sticker has a one-dot tag and the ball has a three-dot tag. Which item needs the bigger pile of tokens to buy?",
      choices: ["The ball with three dots", "The sticker with one dot", "They need the same pile"],
      correct: 0,
    },
    reteach:
      "Let's put a token right on top of each dot. Take the two-dot crayon tag. Put one token on the first dot. Put one token on the second dot. Every dot has a hat now. Slide the tokens off and count them: one, two. That is the price. Now take the three-dot ball tag. Cover each dot with a token, then slide them off and count: one, two, three. See how the three-dot tag made a bigger pile than the two-dot tag? Now you cover the dots on the one-dot sticker tag and count your pile.",
    transfer: {
      setting: "at the pretend fruit stand",
      prompt: "At the pretend fruit stand, a banana has a two-dot tag and a basket of berries has a three-dot tag. You buy the berries. How many tokens do you hand the shopkeeper?",
      choices: ["Two tokens, the same as the banana", "Three tokens, one for each dot on the berries tag", "One token, because berries are small"],
      correct: 1,
    },
    show: {
      prompt: "Buy two things from the class store: first the sticker with one dot, then the ball with three dots. Count out tokens for each. Which answer shows both prices paid correctly?",
      choices: ["Three tokens for the sticker and one for the ball", "One token for the sticker and three for the ball", "Two tokens for each item"],
      correct: 1,
      rubric: {
        what: "counted out one to three tokens to match each posted price and paid two different prices correctly",
        notYet: "Hands over a handful of tokens without looking at the dots on the tag.",
        partly: "Pays one price correctly and pays the second only after the adult points to each dot while counting.",
        yes: "Counts out the matching tokens for both tags on their own and gives the bigger pile for the item with more dots.",
      },
    },
  },
  "aivo.social-studies.k.first-next-last-year": {
    materials: "three school-year photos (first day with name tags, the fall leaf walk, the class garden planting) and a first-next-last strip",
    teach:
      "Things happen in an order: first, next, last. Look at these three photos from our school year. In this one we are wearing name tags and holding brand-new backpacks. That was our very first day, so it goes in the first spot on the strip. In this one we are on our leaf walk with the trees turning colors. That happened after the first day, so it goes in the next spot. In this one we are planting seeds in the class garden in the warm sun. That happened most recently, so it goes in the last spot. First, next, last, and the strip tells the story of our year in order.",
    guided: {
      prompt: "Here are the name-tag photo, the leaf-walk photo and the garden photo. Which photo goes in the first spot on the strip?",
      choices: ["The garden planting photo", "The leaf walk photo", "The name-tag first-day photo"],
      correct: 2,
      hint: "Think about the day we met each other and learned where our cubbies were. Which photo shows that day?",
    },
    practice: {
      prompt: "The first-day photo is already in the first spot and the leaf-walk photo is in the next spot. Which photo belongs in the last spot?",
      choices: ["The garden planting photo", "The first-day photo again", "The leaf walk photo"],
      correct: 0,
    },
    sort: {
      prompt: "Match each school-year photo to its place on the strip.",
      pairs: [
        ["Name tags and new backpacks", "First"],
        ["Leaf walk with colored trees", "Next"],
        ["Planting the class garden", "Last"],
      ],
    },
    check: {
      prompt: "The strip is built: first day, leaf walk, garden. Here is a new photo of the day our class fish arrived. That happened after the leaf walk but before we planted the garden. Where does the fish photo go?",
      choices: ["Before the first-day photo", "Between the leaf walk and the garden", "After the garden photo"],
      correct: 1,
    },
    reteach:
      "Let's use our bodies to feel the order. Put the three photos in a row on the floor. Stand by the first-day photo and say first. Take one step to the leaf-walk photo and say next. Take one more step to the garden photo and say last. Walk it again: first, next, last. Now I mix the photos up. Find the one we lived through earliest, the one with the name tags, and set it down first. Then the one that came after it. Now you find the photo that goes in the last spot and step to it.",
    transfer: {
      setting: "with a family photo album",
      prompt: "At home there are three photos of the same child: a tiny baby wrapped in a blanket, a toddler taking wobbly steps, and a kid riding a bike. Which photo goes in the first spot?",
      choices: ["The kid riding a bike", "The tiny baby in a blanket", "The toddler taking steps"],
      correct: 1,
    },
    show: {
      prompt: "Put the first-day, leaf-walk and garden photos in order on the strip and tell me which is first, next and last. Then place the new class-fish photo where it belongs. Which answer shows the finished strip?",
      choices: ["Garden, fish, leaf walk, first day", "First day, leaf walk, fish, garden", "Fish, first day, garden, leaf walk"],
      correct: 1,
      rubric: {
        what: "ordered three school-year pictures as first, next and last and placed a new event picture into the built order",
        notYet: "Lines photos up in the order they were handed over and does not point to a first or last.",
        partly: "Orders the three photos but places the new fish photo only after the adult asks whether it came before or after the garden.",
        yes: "Orders all three photos, labels first, next and last by pointing or telling, and slots the new photo in the right gap on their own.",
      },
    },
  },
  "aivo.social-studies.k.land-water-sort": {
    materials: "a green land board, a blue water board, and scene pictures of a mountain, a forest, a lake, a river and a beach",
    teach:
      "Our world has land and water. Land is the ground we walk on: dirt, grass, rocks and hills. Water is wet and you can splash in it: lakes, rivers and the sea. Look at this picture of a tall mountain with rocks and trees. That is land, so it goes on the green board. Look at this picture of a wide blue lake with ripples. That is water, so it goes on the blue board. Some pictures show both. In this beach picture, the sandy part is land and the waves are water. I put one finger on the sand for land and one finger on the waves for water.",
    guided: {
      prompt: "Here is the picture of the thick forest with tall trees and a dirt path. Which board does it go on?",
      choices: ["The blue water board", "The green land board", "Halfway between the two boards"],
      correct: 1,
      hint: "Could you walk on it with your shoes, or would you need a boat?",
    },
    practice: {
      prompt: "This picture shows a river rushing between two banks with a little boat floating on it. Where does the river picture belong?",
      choices: ["On the blue water board", "On the green land board", "Back in the pile"],
      correct: 0,
    },
    sort: {
      prompt: "Match each scene picture to the board where it belongs, land or water.",
      pairs: [
        ["Rocky mountain", "Green land board"],
        ["Rippling lake", "Blue water board"],
        ["Forest with a dirt path", "Green land board"],
        ["Rushing river", "Blue water board"],
      ],
    },
    check: {
      prompt: "Look at the beach picture with sand on one side and waves on the other. Where is the land part of this picture?",
      choices: ["The waves rolling in", "The sky above", "The sandy part where the towels are"],
      correct: 2,
    },
    reteach:
      "Let's use our hands to feel the difference. Pat the table. Hard and dry, like land. Now wiggle your fingers like splashing. Wet and moving, like water. Take the mountain picture. Could you pat it and walk on it? Yes, so pat the green board and set it there. Take the lake picture. Would you splash in it? Yes, so wiggle your fingers over the blue board and set it there. Now the beach: pat the sand, wiggle over the waves. Now you take the river picture, decide pat or wiggle, and place it.",
    transfer: {
      setting: "at the park pond",
      prompt: "At the park there is a pond with a grassy field around it and ducks swimming in the middle. If we took a photo of the whole park, where would you point to show the water part?",
      choices: ["The grassy field where people sit", "The pond where the ducks swim", "The path around the edge"],
      correct: 1,
    },
    show: {
      prompt: "Sort the mountain, forest, lake and river pictures onto the land and water boards. Then take the beach picture and point to its land part and its water part. Which sorting is correct?",
      choices: ["Mountain and forest on green, lake and river on blue", "Mountain and lake on green, forest and river on blue", "All four pictures on the blue board"],
      correct: 0,
      rubric: {
        what: "sorted scene pictures onto the land and water boards with at most one mix-up and pointed to land and water in one photo showing both",
        notYet: "Places pictures on either board without naming land or water, and points to one spot when asked about the beach.",
        partly: "Sorts the pictures with one or two mix-ups and finds both parts of the beach after the adult asks where the sand is.",
        yes: "Sorts all pictures correctly or with one mix-up and points to the sand as land and the waves as water on their own.",
      },
    },
  },
  "aivo.social-studies.k.long-ago-today-objects": {
    materials: "a long-ago board with a sepia photo, a today board with a bright photo, and object pictures in pairs: candle and lamp, horse wagon and car, washboard and washing machine, icebox and refrigerator",
    teach:
      "Long ago, before your grandparents were born, people had different things that did the same jobs as our things today. Look at this candle. Long ago, people lit candles to see at night. Today we flip a switch and a lamp turns on. The candle goes on the long-ago board and the lamp goes on the today board. Here is a wagon pulled by a horse. Long ago, that is how families traveled. Today we ride in a car. Wagon on long-ago, car on today. Each old thing has a partner today that does the same job. When I see a modern thing, I ask: what did people use for this long ago?",
    guided: {
      prompt: "Here is a picture of a wooden washboard that people rubbed clothes on to get them clean. Which board does the washboard go on?",
      choices: ["The long-ago board", "The today board", "It does not go on either board"],
      correct: 0,
      hint: "Do we rub our clothes clean on a board today, or do we use a machine?",
    },
    practice: {
      prompt: "Now look at this picture of a refrigerator with a light inside and a freezer on top. Where does the refrigerator picture belong?",
      choices: ["The long-ago board", "The today board", "Under the washboard picture"],
      correct: 1,
    },
    sort: {
      prompt: "Match each long-ago object to the thing that does the same job today.",
      pairs: [
        ["Candle", "Electric lamp"],
        ["Horse and wagon", "Car"],
        ["Washboard", "Washing machine"],
        ["Icebox with a block of ice", "Refrigerator"],
      ],
    },
    check: {
      prompt: "I am holding up the picture of a car. Which picture shows the long-ago partner that did the same job, carrying people places?",
      choices: ["The candle", "The icebox", "The horse and wagon"],
      correct: 2,
    },
    reteach:
      "Let's talk about the job each thing does. Hold the lamp picture. What is its job? Making light. Now look through the old pictures for something whose job is making light. The candle. Lamp on today, candle on long-ago, side by side. Hold the washing machine picture. Its job is cleaning clothes. Find the old thing that cleaned clothes: the washboard. Put them side by side too. Same job, different time. Now you hold the refrigerator picture, say its job, and find its long-ago partner.",
    transfer: {
      setting: "in the museum corner",
      prompt: "In the museum corner there is a picture of a feather quill that people dipped in ink to write with long ago. Which of today's things does the same job?",
      choices: ["A pencil", "A lunch box", "A bicycle"],
      correct: 0,
    },
    show: {
      prompt: "Sort the candle, lamp, wagon, car, washboard and washing machine pictures onto the long-ago and today boards. Then I show you the lamp and you point to its long-ago partner. Which sort is right?",
      choices: ["Candle, wagon and washboard on long-ago; lamp, car and washing machine on today", "Lamp, car and washing machine on long-ago; candle, wagon and washboard on today", "Candle and lamp on long-ago; everything else on today"],
      correct: 0,
      rubric: {
        what: "sorted object pictures onto long-ago and today boards and pointed to the long-ago partner of a shown modern object",
        notYet: "Places pictures by color or size rather than by time, and does not connect the lamp to the candle.",
        partly: "Sorts most pictures correctly and finds the long-ago partner after the adult names the object's job.",
        yes: "Sorts all pictures onto the right boards and points to the candle as the lamp's long-ago partner without help.",
      },
    },
  },
  "aivo.social-studies.k.look-and-tally": {
    materials: "a clipboard with a class question card showing a door with a window, a crayon, and the number cards one to ten",
    teach:
      "When our class has a question, we can go look and count to find the answer. Our question today is: how many doors in our hallway have a window in them? We cannot guess. We walk the hallway and look at each door. Every time I see a door with a window, I make one tally mark, one straight line, on my clipboard. One door with a window, one line. Another door with a window, another line. When the walk is done, I count the lines: one, two, three, four. Four doors have windows. I hold up the number four card to show the class our answer.",
    guided: {
      prompt: "We are walking the hallway. You see a door with a little square window in it. What do you do on your clipboard?",
      choices: ["Make one tally line", "Make two tally lines, one for the door and one for the window", "Draw a picture of the whole door"],
      correct: 0,
      hint: "One door with a window means one line. Just one.",
    },
    practice: {
      prompt: "On the walk you found three doors with windows, one after another. How many tally lines should be on your clipboard now?",
      choices: ["One line", "Six lines", "Three lines"],
      correct: 2,
    },
    sort: {
      prompt: "Match what happens on the looking walk to what you do with your clipboard.",
      pairs: [
        ["You see a door with a window", "Make one tally line"],
        ["You see a door with no window", "Make no mark"],
        ["The walk is finished", "Count the lines"],
      ],
    },
    check: {
      prompt: "The walk is over and your clipboard shows four tally lines. Which number card do you hold up to show the class our answer?",
      choices: ["The number two card", "The number four card", "The number seven card"],
      correct: 1,
    },
    reteach:
      "Let's practice on our own classroom door before we go into the hallway. Look at our door. Does it have a window? Yes. Touch the window with your eyes, then make one line on the clipboard. Say one. Now the closet door. Window? No. Hands still, no line. Pretend we found another door with a window. One line. Say two. Now put your finger on each line and count: one, two. Find the number two card. That is how we show the answer. Now you make a line for one more door with a window and count again.",
    transfer: {
      setting: "on the playground",
      prompt: "Our new class question is: how many benches are on the playground? You walk around and pass a bench, then a slide, then another bench. How many tally lines do you have?",
      choices: ["Three lines, one for each thing you passed", "Two lines, one for each bench", "One line for the slide"],
      correct: 1,
    },
    show: {
      prompt: "Take the clipboard on our hallway walk and make a tally for every door with a window. When we get back, count your tallies and hold up the number card. Which clipboard matches a walk that found five doors with windows?",
      choices: ["A clipboard with five lines and the number five card held up", "A clipboard with one big line and the number one card", "A clipboard with drawings of doors and no number card"],
      correct: 0,
      rubric: {
        what: "marked one tally for each item found on a class looking walk and counted the tallies to show the answer",
        notYet: "Makes marks all over the clipboard or none at all, and does not connect the marks to a number card.",
        partly: "Makes one mark per door with a few reminders and counts the lines with the adult's finger leading.",
        yes: "Makes exactly one tally per door with a window, counts the lines on their own and holds up the matching number card.",
      },
    },
  },
  "aivo.social-studies.k.match-school-helpers": {
    materials: "photo cards of the school nurse, bus driver, custodian and librarian, and picture cards of a bandage, a school bus, a mop and a book cart",
    teach:
      "Many grown-ups help at our school, and each one has a job. Look at this photo of our nurse. When you scrape your knee or feel sick, the nurse checks on you and gives you a bandage. So the nurse photo goes with the bandage card. Here is the bus driver. The bus driver drives the big yellow bus safely to school and home, so that photo goes with the bus card. The custodian keeps our school clean and fixes things, so the custodian goes with the mop card. The librarian helps us find and borrow books, so the librarian goes with the book cart card. When something happens, I think: which helper's job is this?",
    guided: {
      prompt: "Here is the photo of the custodian in work clothes with a ring of keys. Which job card goes with the custodian?",
      choices: ["The bandage card", "The book cart card", "The mop card"],
      correct: 2,
      hint: "Who cleans up when juice spills on the floor at lunch?",
    },
    practice: {
      prompt: "A child's tummy hurts during circle time and they need a grown-up to check on them. Which helper's photo do you point to?",
      choices: ["The nurse", "The bus driver", "The librarian"],
      correct: 0,
    },
    sort: {
      prompt: "Match each school helper photo to the picture of their job.",
      pairs: [
        ["Nurse", "Bandage and thermometer"],
        ["Bus driver", "School bus"],
        ["Custodian", "Mop and bucket"],
        ["Librarian", "Book cart"],
      ],
    },
    check: {
      prompt: "A child lives far from school and needs a safe ride here every morning. Which helper does that job?",
      choices: ["The librarian", "The bus driver", "The nurse"],
      correct: 1,
    },
    reteach:
      "Let's act out each job. Pretend to put a bandage on your arm, gently. Who does that? The nurse. Set the bandage card by the nurse photo. Now pretend to hold a big steering wheel and turn it. Who does that? The bus driver. Set the bus card by that photo. Now pretend to push a mop back and forth across the floor. The custodian. Pretend to put a book on a shelf. The librarian. Each job has a move, and the move tells you the helper. Now you do the mop move and put the mop card where it goes.",
    transfer: {
      setting: "in the lunchroom",
      prompt: "In the lunchroom there is a new helper you have not matched yet: a grown-up in an apron and hairnet handing out trays of food. Which job card would go with this helper?",
      choices: ["A tray of warm food", "A school bus", "A box of bandages"],
      correct: 0,
    },
    show: {
      prompt: "Pair all four helper photos with their job cards. Then I will say a situation and you point to the helper: you cannot find a book about frogs. Which answer is right?",
      choices: ["Point to the custodian, because they have keys to every room", "Point to the librarian, because finding books is their job", "Point to the bus driver, because the bus passes the library"],
      correct: 1,
      rubric: {
        what: "paired each of four school helpers with the matching job card and pointed to the helper for a named situation",
        notYet: "Sets job cards beside photos at random and points to any helper when a situation is named.",
        partly: "Pairs three of four helpers correctly and finds the right helper for a situation after the adult repeats what the person does.",
        yes: "Pairs all four helpers with their jobs and points to the right helper for feeling sick, riding to school or finding a book without help.",
      },
    },
  },
  "aivo.social-studies.k.one-choice-at-a-time": {
    materials: "two choice-time boards (block corner and painting easel), each child's name card, and the let-it-go basket",
    teach:
      "At choice time you can pick one activity, and picking one means letting the other one go for now. Look at these two boards: the block corner and the painting easel. I hold my name card. I think: which one do I want more today? I want to build, so I stick my name card on the block board. Now the painting easel is the one I gave up. I can point to it and say: I let go of painting today. That is not sad; it just means I cannot be in two places at once. Tomorrow I might choose painting and let go of blocks.",
    guided: {
      prompt: "It is choice time. You stick your name card on the block corner board. Which activity did you give up for today?",
      choices: ["The block corner", "The painting easel", "Both of them"],
      correct: 1,
      hint: "Your name card is on one board. Look at the board that does not have your name.",
    },
    practice: {
      prompt: "Today the two boards are the puzzle table and the painting easel. Your friend Theo moves his name card to the puzzle table. What did Theo let go of?",
      choices: ["The painting easel", "The puzzle table", "Nothing, he can do both"],
      correct: 0,
    },
    sort: {
      prompt: "Match where each child put their name card to the activity they gave up.",
      pairs: [
        ["Name card on the block corner, when the other board was painting", "Gave up painting"],
        ["Name card on the painting easel, when the other board was puzzles", "Gave up puzzles"],
        ["Name card on the sand table, when the other board was the book nook", "Gave up the book nook"],
      ],
    },
    check: {
      prompt: "Mina really wants to build and also wants to paint. She can pick only one. She puts her name card on the painting board. Which activity should Mina point to as the one she gave up?",
      choices: ["The painting easel", "The snack table", "The block corner"],
      correct: 2,
    },
    reteach:
      "Let's hold both choices in our hands. Put a block in one hand and a paintbrush in the other. You can only keep one for choice time. Squeeze the one you want. You kept the block. Now gently set the paintbrush in the let-it-go basket. That basket shows the one you gave up. Point to it and say: I let go of painting. Now stick your name card on the block board. Your hand shows your choice, and the basket shows what you gave up. Now you try it with a puzzle piece and a crayon.",
    transfer: {
      setting: "at the snack table",
      prompt: "At the snack table you may take one bowl: apple slices or crackers. You pick the crackers. What did you let go of this time?",
      choices: ["The crackers", "The apple slices", "The whole snack"],
      correct: 1,
    },
    show: {
      prompt: "Move your name card to one of today's two boards, the block corner or the painting easel. Then show me the one you gave up. Which answer shows the skill?",
      choices: ["Name card on blocks, then pointing to the easel as the one let go", "Name card on both boards at once", "Name card on blocks, then pointing to the blocks again"],
      correct: 0,
      rubric: {
        what: "moved their name card to one of two activity boards and pointed to or named the activity they gave up",
        notYet: "Holds the name card without placing it, or places it and cannot indicate the other activity.",
        partly: "Places the name card and names the given-up activity after the adult points at the empty board.",
        yes: "Places the name card on one board and points to or names the other activity as the one they let go, unprompted.",
      },
    },
  },
  "aivo.social-studies.k.photo-drawing-sort": {
    materials: "a photograph board with a camera picture, a drawing board with a crayon picture, and six pictures of our playground: three photos and three drawings",
    teach:
      "There are two kinds of pictures. A photograph is made with a camera. It shows exactly what was in front of the camera at that moment: the real slide, the real sky, the real kids. A drawing is made by a person with crayons, pencils or paint. The person decides what to put in it, so it might have a purple sky or a slide that is extra tall. Look at this picture of our slide. The edges are sharp, the colors look real, and you can see tiny scratches on the metal. That is a photograph; it goes on the camera board. This other picture has crayon strokes and a smiley sun. A person drew it; it goes on the crayon board.",
    guided: {
      prompt: "Here is a picture of the climbing bars. You can see every bolt, a shadow on the ground and a real cloud. Which board does it go on?",
      choices: ["The drawing board with the crayon", "The photograph board with the camera", "Neither board"],
      correct: 1,
      hint: "Does it look like what your eyes see when you stand at the climbing bars, or like something made with crayons?",
    },
    practice: {
      prompt: "This picture of the sandbox has wobbly crayon lines, a huge smiling sun and a green sky. Where does it belong?",
      choices: ["The photograph board", "The drawing board", "On the floor between the boards"],
      correct: 1,
    },
    sort: {
      prompt: "Match each playground picture to the board it belongs on.",
      pairs: [
        ["Picture with real shadows and tiny scratches on the slide", "Photograph board"],
        ["Picture with crayon strokes and a smiley sun", "Drawing board"],
        ["Picture with a purple sky and stick-figure kids", "Drawing board"],
        ["Picture that looks just like standing on the playground", "Photograph board"],
      ],
    },
    check: {
      prompt: "We want to know exactly what the swings looked like on the day the picture was made. Which kind of picture shows exactly what was in front of the camera?",
      choices: ["The drawing, because the artist can add details", "The photograph, because the camera caught what was really there", "Both show it the same way"],
      correct: 1,
    },
    reteach:
      "Let's be a camera and then be an artist. Make a little square with your fingers and look through it at the real slide. Click. A camera copies exactly what it sees; it cannot add a smiley sun. Now pretend to hold a crayon and draw the slide in the air. You could make it rainbow colored if you wanted, because an artist chooses. Pick up a picture. Ask: could a camera see this, or did someone choose it? Real shadows and real colors, camera board. Crayon lines and made-up colors, crayon board. Now you pick one picture and ask the question out loud.",
    transfer: {
      setting: "in the library",
      prompt: "In the library you open a book about dogs. One page has a picture of a dog with every hair showing and a real leash on real grass. The other page has a painted dog with big round eyes. Which page is the photograph?",
      choices: ["The page with every hair and real grass", "The page with the painted dog", "Neither, books only have drawings"],
      correct: 0,
    },
    show: {
      prompt: "Sort the six playground pictures onto the photograph and drawing boards. Then point to the board that shows exactly what was in front of the camera. Which answer shows the skill?",
      choices: ["All pictures on the drawing board, then pointing to it", "Photos on the camera board, drawings on the crayon board, then pointing to the camera board", "Photos on the crayon board, drawings on the camera board, then pointing to the crayon board"],
      correct: 1,
      rubric: {
        what: "sorted picture sources onto photograph and drawing boards and pointed to the kind that shows exactly what was in front of the camera",
        notYet: "Puts pictures on either board without looking for camera or crayon clues, and does not pick a board when asked about the camera.",
        partly: "Sorts most pictures correctly with one or two mix-ups and picks the photograph board after a reminder about what a camera does.",
        yes: "Sorts all six pictures correctly and points to the photograph board as the one showing what was really there, without help.",
      },
    },
  },
  "aivo.social-studies.k.question-card-pick": {
    materials: "three question cards (who, with a face; what, with a question-mark box; where, with a map pin) and a mystery bag with a hidden object",
    teach:
      "When we wonder about something, we can ask a question. We have three question cards. The who card has a face on it; we use it to ask about a person. The what card has a question-mark box; we use it to ask what a thing is. The where card has a map pin; we use it to ask about a place. Here is a mystery bag. I cannot see inside. I wonder what is in it, so I pick the what card and hold it up. I ask: what is in the bag? Then I wait quietly for the answer. Picking the card is step one; asking and waiting is step two.",
    guided: {
      prompt: "You are holding the mystery bag and you want to know what the lumpy thing inside is. Which question card do you pick?",
      choices: ["The who card with the face", "The where card with the map pin", "The what card with the question-mark box"],
      correct: 2,
      hint: "You want to know what the thing is. Which card has the word that starts your wondering?",
    },
    practice: {
      prompt: "Here is a photo of a grown-up you have never seen, standing in our hallway. You want to know who that person is. Which card do you pick?",
      choices: ["The who card", "The what card", "The where card"],
      correct: 0,
    },
    sort: {
      prompt: "Match each wondering to the question card that asks it.",
      pairs: [
        ["I wonder who that grown-up is", "Who card with the face"],
        ["I wonder what is inside the box", "What card with the question-mark"],
        ["I wonder where this photo was taken", "Where card with the map pin"],
      ],
    },
    check: {
      prompt: "This photo shows a building with a red roof that nobody recognizes, and we want to know the place it is in. Which card will you play?",
      choices: ["The what card", "The where card", "The who card"],
      correct: 1,
    },
    reteach:
      "Let's learn the cards with our hands. Touch the face on the who card and point at a person. Who is for people. Touch the box on the what card and tap a thing on the table. What is for things. Touch the pin on the where card and sweep your arm around the room. Where is for places. Now shake the mystery bag. Person, thing or place? A thing. Tap the what card. Hold it up high and say: what is in the bag? Now close your mouth and wait for the answer. Now you try the who card with this photo of a visitor.",
    transfer: {
      setting: "with a classroom visitor",
      prompt: "A firefighter is visiting our room. You wonder where the fire station is. Which card do you hold up, and what do you do right after you ask?",
      choices: ["The where card, then wait quietly for the answer", "The who card, then ask another question right away", "The what card, then put the card back"],
      correct: 0,
    },
    show: {
      prompt: "Here is a new mystery object under a cloth. Pick a question card, ask or play your question, and wait for the answer. Which shows the skill done well?",
      choices: ["Picking the what card, asking what is under the cloth, and waiting", "Picking all three cards and holding them up together", "Lifting the cloth without asking"],
      correct: 0,
      rubric: {
        what: "picked a who, what or where question card to ask about a mystery object or photo, asked or played it, and waited for the answer",
        notYet: "Grabs a card without matching it to the wondering, or asks and keeps talking without waiting.",
        partly: "Picks the fitting card after the adult restates the wondering and waits for the answer with a reminder.",
        yes: "Picks the card that fits the wondering, asks or plays it clearly, and waits quietly for the answer on their own.",
      },
    },
  },
  "aivo.social-studies.k.sort-needs-wants": {
    materials: "a needs board with a house picture, a wants board with a star, and picture cards of water, a warm coat, a bed, a toy robot, candy and a balloon",
    teach:
      "Some things people must have to stay healthy and safe. We call those needs. Water to drink, food to eat, a warm coat when it is cold, a safe place to sleep. Other things are fun or nice to have, but we can be okay without them. We call those wants. A toy robot, candy, a balloon. Look at this card of a glass of water. Everyone must drink water every day, so it goes on the needs board with the house. Look at this toy robot. It is fun, but you can live without it, so it goes on the wants board with the star. When I see a pair, I ask: which one would a person be hurt without?",
    guided: {
      prompt: "Here are two cards: a glass of water and a bag of candy. A person must have one of them to stay healthy. Which card is the need?",
      choices: ["The glass of water", "The bag of candy", "Both are needs"],
      correct: 0,
      hint: "Which one would make you sick to go without for days and days?",
    },
    practice: {
      prompt: "Now you are holding the warm coat card. It is snowy and freezing outside. Which board does the coat go on?",
      choices: ["The wants board with the star", "The needs board with the house", "Leave it off both boards"],
      correct: 1,
    },
    sort: {
      prompt: "Match each picture card to the board it belongs on, needs or wants.",
      pairs: [
        ["Glass of water", "Needs board"],
        ["Bed to sleep in", "Needs board"],
        ["Toy robot", "Wants board"],
        ["Balloon", "Wants board"],
      ],
    },
    check: {
      prompt: "Here is a pair: a bed to sleep in and a video game. Which one is the need, the thing a person must have?",
      choices: ["The video game", "Neither one", "The bed to sleep in"],
      correct: 2,
    },
    reteach:
      "Let's ask the body question for each card. Hold the water card. Does your body need this to stay okay? Yes, you get sick without water. Put it on the house board. Hold the balloon. Does your body need a balloon? No, you would be fine without it. Star board. Hold the bed. Does your body need a place to sleep? Yes. House board. Hold the candy. Would your body be fine without candy? Yes, so star board. Needs keep our bodies okay; wants are extras. Now you ask the body question for the toy robot card.",
    transfer: {
      setting: "at the pretend grocery store",
      prompt: "At the pretend grocery store you fill a basket for a family that only has a few tokens. Which item should go in the basket first because the family needs it?",
      choices: ["A bag of lollipops", "A loaf of bread", "A sparkly pinwheel"],
      correct: 1,
    },
    show: {
      prompt: "Sort the water, coat, bed, toy robot, candy and balloon cards onto the needs and wants boards. Then I show you a pair, water and candy, and you pick the need. Which answer is correct?",
      choices: ["Water, coat and bed on needs; robot, candy and balloon on wants; then picking water", "Robot, candy and balloon on needs; water, coat and bed on wants; then picking candy", "All six cards on the wants board; then picking candy"],
      correct: 0,
      rubric: {
        what: "sorted needs and wants onto two boards with at most one mix-up and picked the need from a need-want pair",
        notYet: "Sorts by what they like best rather than by what people must have, and picks the treat from the pair.",
        partly: "Sorts with one or two mix-ups and picks the need after the adult asks which one keeps a body healthy.",
        yes: "Sorts all cards correctly or with one mix-up and picks the need from the pair without help.",
      },
    },
  },
  "aivo.social-studies.k.sort-rule-cards": {
    materials: "a follows-our-rules board with a thumbs-up and a breaks-our-rules board with a stop hand, plus picture cards of walking feet in the hall, a raised hand, grabbing a toy, running indoors, putting blocks away and throwing sand",
    teach:
      "Our class has rules that keep everyone safe and happy: walking feet inside, raise your hand to talk, gentle hands, and clean up what you use. Look at this picture: a child walking slowly in the hallway. That follows our walking-feet rule, so it goes on the thumbs-up board. Look at this picture: a child yanking a toy out of a friend's hands. That breaks our gentle-hands rule, so it goes on the stop-hand board. When I see a picture, I ask: which rule is this about, and is the child following it or breaking it?",
    guided: {
      prompt: "Here is a picture of a child with one hand up high, waiting for the teacher to call on them. Which board does it go on?",
      choices: ["The follows-our-rules board", "The breaks-our-rules board", "In the middle, because it is both"],
      correct: 0,
      hint: "Think about our raise-your-hand rule. Is this child doing it?",
    },
    practice: {
      prompt: "This picture shows a child running between the tables inside the classroom. Where does the running picture go?",
      choices: ["The follows-our-rules board", "Back in the pile", "The breaks-our-rules board"],
      correct: 2,
    },
    sort: {
      prompt: "Match each classroom action picture to the board where it belongs.",
      pairs: [
        ["Walking feet in the hall", "Follows our rules"],
        ["Putting blocks back on the shelf", "Follows our rules"],
        ["Grabbing a toy from a friend", "Breaks our rules"],
        ["Throwing sand at the sand table", "Breaks our rules"],
      ],
    },
    check: {
      prompt: "Look at this pair: one child is putting the blocks back on the shelf, and the other child is leaving blocks all over the rug and walking away. Which picture follows our rules?",
      choices: ["Leaving the blocks on the rug", "Putting the blocks back on the shelf", "Both pictures follow our rules"],
      correct: 1,
    },
    reteach:
      "Let's say each rule and then look for it. Say it with me: walking feet. Now look at the running picture. Is that walking feet? No, so it goes to the stop hand. Say: gentle hands. Look at the grabbing picture. Gentle? No, stop hand. Say: raise your hand. Look at the raised-hand picture. Yes, thumbs up. Say: clean up. Look at the putting-blocks-away picture. Yes, thumbs up. We say the rule first, then check the picture. Now you say the rule and sort the throwing-sand picture.",
    transfer: {
      setting: "on the playground",
      prompt: "On the playground we have a rule: wait your turn at the slide. Here is a pair: one child waits at the bottom of the ladder while a classmate goes up, and another child shoves ahead to climb before everyone else. Which picture follows the rule?",
      choices: ["Pushing past to climb first", "Standing in line behind a friend", "Neither one"],
      correct: 1,
    },
    show: {
      prompt: "Sort all six action pictures onto the follows and breaks boards. Then I show you a pair, walking feet and running inside, and you pick the one that follows our rules. Which answer is right?",
      choices: ["Walking, raised hand and putting blocks away on follows; grabbing, running and throwing sand on breaks; then picking walking", "Grabbing, running and throwing sand on follows; walking, raised hand and blocks on breaks; then picking running", "All six on the follows board; then picking running"],
      correct: 0,
      rubric: {
        what: "sorted classroom action pictures onto follows-our-rules and breaks-our-rules boards with at most one mix-up and picked the rule-following picture from a pair",
        notYet: "Puts pictures on the boards without naming a rule and picks either picture from the pair.",
        partly: "Sorts with one or two mix-ups and picks the rule-following picture after the adult names the rule.",
        yes: "Sorts all six pictures correctly or with one mix-up and picks the rule-following picture from the pair on their own.",
      },
    },
  },
  "aivo.social-studies.k.spend-save-jars": {
    materials: "a spend jar with a small sticker picture on it, a save jar with a big teddy bear picture on it, and three tokens earned at the class store",
    teach:
      "When you earn tokens, you get to decide what to do with them. Here are two jars. The spend jar has a picture of a little sticker. Tokens in this jar are for buying a small thing today. The save jar has a picture of a big teddy bear. Tokens in this jar wait and pile up so one day you can buy a big thing. Say I earned two tokens for helping at the class store. If I want a sticker right now, I drop them in the spend jar. If I am hoping for the big bear, which costs six tokens, I drop them in the save jar and let them grow. The save jar is the one that helps you get something bigger later.",
    guided: {
      prompt: "You earned two tokens and you want to buy a sticker from the class store today. Which jar do you put your tokens in?",
      choices: ["The save jar with the teddy bear", "The spend jar with the sticker", "Keep them in your pocket"],
      correct: 1,
      hint: "You want something small right now. Which jar is for right now?",
    },
    practice: {
      prompt: "Jordan has two tokens but really wants the big teddy bear that costs six tokens. Jordan decides to wait for it. Which jar should Jordan use?",
      choices: ["The spend jar", "The save jar", "Either jar is the same"],
      correct: 1,
    },
    sort: {
      prompt: "Match each plan for the tokens to the jar that fits it.",
      pairs: [
        ["Buy a small sticker today", "Spend jar"],
        ["Pile up tokens for the big bear", "Save jar"],
        ["Buy a crayon right now", "Spend jar"],
        ["Wait for the big puzzle later", "Save jar"],
      ],
    },
    check: {
      prompt: "A friend asks which jar helps you get a bigger item later, after lots of store visits. Which jar do you point to?",
      choices: ["The save jar", "The spend jar", "Neither jar helps"],
      correct: 0,
    },
    reteach:
      "Let's watch the jars fill. Put one token in the spend jar and pretend to buy a sticker. The jar is empty again. Put one token in the save jar. Next store visit, put another in the save jar. Look: two tokens, and they are still there. Another visit, another token. Three. The save jar keeps growing because we do not take the tokens out. When it reaches six, the big bear is ours. The spend jar is fun now; the save jar is big later. Now you drop a token in the jar that grows.",
    transfer: {
      setting: "at home with a piggy bank",
      prompt: "At home a child gets a coin for helping fold laundry. They want a bicycle one day, and bicycles cost many, many coins. Where should the coin go to help them get the bicycle?",
      choices: ["Into the piggy bank to save with the others", "Into the vending machine for gum today", "Under the couch cushion"],
      correct: 0,
    },
    show: {
      prompt: "You just earned three tokens at the class store. Put them in the jar you choose and tell me your choice. Then point to the jar that helps you get a bigger item later. Which answer shows both parts?",
      choices: ["Dropping tokens in one jar, saying the choice, and pointing to the save jar for later", "Dropping tokens in both jars and pointing to the spend jar for later", "Holding the tokens and pointing to the store tray"],
      correct: 0,
      rubric: {
        what: "placed earned tokens into the spend or save jar and pointed to or named the jar that helps them get a bigger item later",
        notYet: "Holds the tokens or drops them in a jar without a reason, and does not pick a jar for a bigger item.",
        partly: "Chooses a jar and tells the choice, and points to the save jar after the adult asks which jar keeps growing.",
        yes: "Chooses a jar, tells why, and points to the save jar as the one for a bigger item later without a reminder.",
      },
    },
  },
  "aivo.social-studies.k.token-class-vote": {
    materials: "two story-choice pictures (a bear story and a fish story) taped to the table, one token per child, and the vote stacks",
    teach:
      "When our class has to pick one thing, we can vote. Voting means everyone gets one token and puts it under the choice they like. Look: here is the bear story picture and here is the fish story picture. I want the bear story, so I put my one token under the bear picture. Just one token, under one picture. When everyone has voted, we stack the tokens under each picture into towers. Then we look: which tower is taller? The taller tower got more tokens, so that choice wins. If the bear tower is taller, the class reads the bear story.",
    guided: {
      prompt: "You are holding your one token. You want the class to read the fish story. Where does your token go?",
      choices: ["Under the fish story picture", "Under both pictures, one half each", "In your pocket to keep"],
      correct: 0,
      hint: "One token under the one picture you want.",
    },
    practice: {
      prompt: "The vote is done and the tokens are stacked. The bear stack is tall and the fish stack is short. Which choice did the class pick?",
      choices: ["The fish story, because the stack is short", "The bear story, because its stack is taller", "Neither, we need to vote again"],
      correct: 1,
    },
    sort: {
      prompt: "Match each part of our class vote to what it means.",
      pairs: [
        ["One token under one picture", "One vote"],
        ["The taller stack", "The choice that won"],
        ["The shorter stack", "The choice with fewer votes"],
      ],
    },
    check: {
      prompt: "The class voted on which song to sing. After stacking, the clapping-song stack is shorter and the counting-song stack is taller. Point to the winning choice.",
      choices: ["The clapping song", "Both songs tie", "The counting song"],
      correct: 2,
    },
    reteach:
      "Let's vote with just the two of us so it is easy to see. You hold one token. I hold one token. Pick the picture you like and set your token under it. I set mine. Now let's add two friends' tokens. Stack them up under each picture. Hold your hand flat on top of each stack. Which hand is higher? That stack has more tokens, so that choice wins. Taller means more, more means it won. Now you point to the stack that would win if we added one more token to it.",
    transfer: {
      setting: "at snack time",
      prompt: "At snack time the class votes between apple slices and orange slices with tokens. The apple stack has many tokens and the orange stack has only a few. Which snack will the class have?",
      choices: ["Apple slices, because that stack is taller", "Orange slices, because that stack is shorter", "Crackers, because nobody voted"],
      correct: 0,
    },
    show: {
      prompt: "Vote with your token for the bear story or the fish story. When the stacks are built, point to the choice that won. Which answer shows both steps done right?",
      choices: ["One token under one picture, then pointing to the taller stack", "Two tokens under one picture, then pointing to the shorter stack", "One token under one picture, then pointing to your own choice even if its stack is shorter"],
      correct: 0,
      rubric: {
        what: "placed one token under one picture choice to vote and pointed to the taller stack as the winning choice",
        notYet: "Keeps the token, places it between the pictures, or points to their own choice no matter the stack heights.",
        partly: "Votes with one token and finds the taller stack after the adult puts their hands on top of both stacks.",
        yes: "Votes with one token under one picture and points to the taller stack as the winner on their own.",
      },
    },
  },
  "aivo.social-studies.k.walk-the-route": {
    materials: "a picture map from our room to the library showing the water fountain, the big window, the office door and the library door, with a check-off crayon",
    teach:
      "A picture map can lead us somewhere. This map shows the way from our room to the library. Along the path there are pictures of things we will pass, called landmarks: first the water fountain, then the big window, then the office door, and last the library door. Before I move, I put my finger on the first landmark, the water fountain, and say: we are looking for the fountain. We walk until we see the real fountain, and I check it off with the crayon. Then I put my finger on the next picture, the big window, before we move again. Point, walk, check. Point, walk, check, all the way to the library.",
    guided: {
      prompt: "We are standing at our classroom door with the map. Which landmark do you put your finger on before we start walking?",
      choices: ["The library door, because that is where we end", "The water fountain, because it is the first picture on the path", "The office door, because it is in the middle"],
      correct: 1,
      hint: "Follow the path on the map from our room. What is the very first picture you touch?",
    },
    practice: {
      prompt: "We reached the water fountain and you checked it off. Before we move again, which landmark do you point to on the map?",
      choices: ["The water fountain again", "The library door", "The big window"],
      correct: 2,
    },
    sort: {
      prompt: "Match each landmark on the library route to its order on the walk.",
      pairs: [
        ["Water fountain", "First landmark"],
        ["Big window", "Second landmark"],
        ["Office door", "Third landmark"],
        ["Library door", "Last landmark"],
      ],
    },
    check: {
      prompt: "You just checked off the big window. A friend says to run ahead and look for the library door now. What does the map say to look for next?",
      choices: ["The office door", "The library door", "The water fountain"],
      correct: 0,
    },
    reteach:
      "Let's do the map with our fingers before our feet. Put your finger on our room. Slide it along the path until you bump into the first picture. Fountain. Say fountain. Now look up and find the real fountain down the hall. Walk to it. Touch it. Make a check mark on the picture. Finger back on the map, slide to the next picture. Window. Say window, look up, find it, walk, touch, check. One picture at a time, finger first, then feet. Now you slide your finger to the next landmark and tell me what we look for.",
    transfer: {
      setting: "on the way to the playground",
      prompt: "Here is a new picture map to the playground. The landmarks are the gym doors, the coat hooks, and the exit door. You have checked off the gym doors. What do you point to next?",
      choices: ["The exit door", "The coat hooks", "The gym doors again"],
      correct: 1,
    },
    show: {
      prompt: "Use the picture map to lead us from our room to the library. Point to each landmark before we move and check it off when we reach it. Which answer shows the route followed well?",
      choices: ["Pointing to each landmark in order before walking to it, and checking off all four", "Walking straight to the library and checking off all four at the end", "Checking off every picture before leaving the classroom"],
      correct: 0,
      rubric: {
        what: "followed a picture-map route to another school spot, pointing to the next landmark before moving and checking off each one in order",
        notYet: "Walks ahead without looking at the map, or checks off pictures that have not been reached.",
        partly: "Checks off each landmark when reached but points to the next one only after the adult asks what comes next.",
        yes: "Points to the next landmark before moving every time and checks off all four landmarks in order on their own.",
      },
    },
  },
  "aivo.social-studies.k.where-money-comes-from": {
    materials: "a money-comes-from board with three spaces, and picture cards of a wrapped gift with a coin inside, a child feeding a pet for chores, and a child getting weekly allowance coins",
    teach:
      "Kids get money in a few ways. One way is a gift: a grandparent or friend gives you a coin inside a card on a special day. One way is chores: you do a job at home, like feeding the pet or setting the table, and you earn a coin for your work. One way is an allowance: a grown-up gives you a little money every week, the same each time. Here is our money-comes-from board with three spaces. The gift card goes in the gift space, the feeding-the-pet card goes in the chores space, and the weekly coins card goes in the allowance space. When we hear a story about a kid getting money, we ask: was it a gift, a chore, or allowance?",
    guided: {
      prompt: "In the story, Sam's uncle mails a birthday card with a shiny coin taped inside. Which space on the board does Sam's money belong in?",
      choices: ["The chores space", "The gift space", "The allowance space"],
      correct: 1,
      hint: "Did Sam work for the coin, or did someone give it to him for a special day?",
    },
    practice: {
      prompt: "Lina feeds the family cat every morning for a week, and then her mom hands her a coin for the job. Which card matches how Lina got her money?",
      choices: ["The chores card", "The gift card", "The allowance card"],
      correct: 0,
    },
    sort: {
      prompt: "Match each way a child got money to its space on the money-comes-from board.",
      pairs: [
        ["Coin inside a birthday card from grandma", "Gift"],
        ["Coin for sweeping the porch", "Chores"],
        ["Same two coins every Saturday", "Allowance"],
      ],
    },
    check: {
      prompt: "Every Saturday morning, Dev's dad gives him the same two coins, whether or not he did any jobs. Which space does Dev's money go in?",
      choices: ["The gift space", "The chores space", "The allowance space"],
      correct: 2,
    },
    reteach:
      "Let's act out all three ways. First, pretend I hand you a card for your birthday and a coin falls out. You did nothing to earn it; it is a gift. Tap the gift space. Second, pretend to sweep the floor with a broom, then I hand you a coin. You worked for it; that is a chore. Tap the chores space. Third, pretend it is Saturday and I hand you two coins, like every Saturday. That is allowance. Tap the allowance space. Gift is given, chores are earned, allowance comes every week. Now you act out one way and tap its space.",
    transfer: {
      setting: "on the story rug",
      prompt: "In a new story, a child named Ravi waters his neighbor's plants while she is away, and when she comes home she gives him a coin. How did Ravi get his money?",
      choices: ["As a weekly allowance", "By doing a chore", "As a birthday gift"],
      correct: 1,
    },
    show: {
      prompt: "Place the gift, chores and allowance cards in their spaces on the board. Then listen to this story: Ama gets a coin in a card from her auntie for the new year. Point to how Ama got her money. Which answer is right?",
      choices: ["All three cards placed, then pointing to the gift space for Ama", "All three cards placed, then pointing to the chores space for Ama", "Cards stacked in one space, then pointing to the allowance space for Ama"],
      correct: 0,
      rubric: {
        what: "matched gift, chores and allowance cards onto the money-comes-from board and selected one way a child in a story got money",
        notYet: "Places cards in any space and does not connect the story to a way of getting money.",
        partly: "Places the three cards correctly and picks the story's way after the adult asks whether the child worked for the coin.",
        yes: "Places all three cards correctly and tells, signs or points to the right way the story child got money without help.",
      },
    },
  },
  "c3.depth.2.geo.2.photographs": {
    materials: "a simple map of our school grounds with the playground, the garden beds and the front entrance drawn on it, and three photographs taken at those spots",
    teach:
      "A map shows where places are, and a photograph shows what a place looks like. Here is a map of our school grounds. The playground is drawn here with a little slide shape, the garden beds are these rectangles by the fence, and the front entrance is this door shape at the bottom. Now look at these photographs. This photo shows the red slide with kids on it. It was taken at the playground, so I set it on the slide shape. This photo shows tomato plants in wooden boxes, so it goes on the garden rectangles. The map tells me where the garden is. The photo tells me things the map cannot: the plants are green and tall, and there is a watering can on the ground.",
    guided: {
      prompt: "Here is the photograph of tomato plants growing in wooden boxes next to a fence. Where on the school map does this photo go?",
      choices: ["On the slide shape at the playground", "On the garden rectangles by the fence", "On the door shape at the front entrance"],
      correct: 1,
      hint: "Look at what is in the photo. Where at our school do plants grow in boxes?",
    },
    practice: {
      prompt: "This photograph shows the big front doors with the school sign above them and a bench outside. Where does it belong on the map?",
      choices: ["On the door shape at the front entrance", "On the garden rectangles", "On the slide shape"],
      correct: 0,
    },
    sort: {
      prompt: "Match each photograph to the place on the school map where it was taken.",
      pairs: [
        ["Photo of the red slide with kids", "Slide shape at the playground"],
        ["Photo of tomato plants in wooden boxes", "Garden rectangles by the fence"],
        ["Photo of the front doors and school sign", "Door shape at the entrance"],
      ],
    },
    check: {
      prompt: "The map shows the garden as plain rectangles. Look at the garden photo. Which of these is something the photo tells you that the map does not?",
      choices: ["That the garden is next to the fence", "That the plants are green and there is a watering can on the ground", "That the garden is at our school"],
      correct: 1,
    },
    reteach:
      "Let's hold the photo up next to the real place in our minds. Look at the slide photo. Close your eyes and picture where you go down the slide. Open your eyes and find the slide drawing on the map. Put the photo there. Now look closer at the photo than the map lets you. The map just shows a shape. The photo shows the slide is red, the ground is soft and there are kids laughing. Say one thing you see in the photo that the map does not show. Now you try with the front-door photo: find its spot, then tell me one extra thing the photo shows.",
    transfer: {
      setting: "at the neighborhood park",
      prompt: "At the park there is a map with a pond, a picnic shelter and a swing set drawn on it. You take a photograph of ducks paddling near some reeds. Where does your photo go on the park map, and what does it show that the map does not?",
      choices: ["On the pond, and it shows there are ducks and reeds", "On the swing set, and it shows how many swings there are", "On the picnic shelter, and it shows the color of the roof"],
      correct: 0,
    },
    show: {
      prompt: "Place all three photographs on the school map where they were taken. Then pick one photo and tell me one thing it shows that the map alone does not. Which answer shows the skill?",
      choices: ["Slide photo on the playground, plant photo on the garden, door photo on the entrance, then naming a detail from one photo", "All three photos stacked on the entrance, then naming where the school is", "Photos placed at random, then saying the map is bigger"],
      correct: 0,
      rubric: {
        what: "matched three photographs to the places on a simple map where they were taken and told or showed one thing a photo reveals that the map does not",
        notYet: "Sets photos on the map without matching what is pictured to a drawn place, and repeats a map fact when asked about the photo.",
        partly: "Matches two of three photos on their own and names a photo detail after the adult asks what colors or things they see.",
        yes: "Matches all three photos and offers a detail only the photo shows, such as the color of the slide or the watering can, without prompting.",
      },
    },
  },
  "c3.k2.d1.q1": {
    materials: "four big-question cards with pictures (who built our school, what games did children play long ago, why do families have special days, where did our grandparents live as kids) and a this-matters-to-me heart sticker",
    teach:
      "A big question is a question about people, places or the past that takes lots of looking to answer. It is not a small question like where is my coat. Here are four big questions on cards. This one asks who built our school. This one asks what games children played long ago. This one asks why families have special days. This one asks where our grandparents lived when they were little. When I pick a big question, I also say why I care about it. I love hearing my grandpa's stories, so I pick the grandparents card and put my heart sticker on it. I care about it because it is about my own family.",
    guided: {
      prompt: "You love playing tag and hopscotch at recess. Which big question would you most want to find out about, because it connects to something you love?",
      choices: ["What games did children play long ago?", "Who built our school?", "Where did our grandparents live as kids?"],
      correct: 0,
      hint: "Which card has a picture of children playing?",
    },
    practice: {
      prompt: "Which of these is a big question about people or the past, the kind that takes lots of looking to answer?",
      choices: ["Can I have a turn with the red marker?", "Who built our school, and what did it look like when it was new?", "Where did I leave my water bottle?"],
      correct: 1,
    },
    sort: {
      prompt: "Match each big question to a reason a child might care about it.",
      pairs: [
        ["Who built our school?", "I come here every single day"],
        ["What games did children play long ago?", "I love playing games at recess"],
        ["Why do families have special days?", "My family has a special day coming"],
      ],
    },
    check: {
      prompt: "Noor picks the card about where grandparents lived as kids and puts her heart sticker on it. The teacher asks why she cares. Which answer gives a personal reason?",
      choices: ["Because the card is on top of the pile", "Because her grandma tells stories about her village and Noor wants to see it on a map", "Because the teacher said to pick one"],
      correct: 1,
    },
    reteach:
      "Let's find the question that touches your own life. Look at each card and I will say it out loud. Who built our school? Think: do you come here every day? Maybe you care. What games did children play long ago? Think: do you love games? Why do families have special days? Think: does your family have a special day? Where did grandparents live? Think: do you have a grandparent with stories? Whichever one made your heart feel a little jump, that is yours. Put the heart sticker on it and say: I care because. Now you finish that sentence.",
    transfer: {
      setting: "at a family meal",
      prompt: "At dinner, a child wonders out loud: why does our family eat this special bread only once a year? Is that a big question about people or the past, and why might the child care?",
      choices: ["Yes, it is a big question, and the child cares because it is their own family's special day", "No, it is a small question, because bread is food", "No, because only grown-ups can ask big questions"],
      correct: 0,
    },
    show: {
      prompt: "Look at the four big-question cards. Pick the one you most want to find out about, put your heart sticker on it, and tell or show me why you care. Which answer shows the skill?",
      choices: ["Picking a card and giving a reason from your own life", "Picking the card nearest to you and saying nothing", "Putting a heart sticker on every card"],
      correct: 0,
      rubric: {
        what: "selected a big question about people or the past and showed or told a personal reason for caring about it",
        notYet: "Takes whichever card is closest and gives no reason, or names a small everyday question instead.",
        partly: "Chooses a big question and gives a personal reason after the adult asks what it reminds them of.",
        yes: "Chooses a big question and, without prompting, connects it to their own family, play or daily life.",
      },
    },
  },
  "c3.k2.d1.q2": {
    materials: "four topic boards (people and rules, with two people shaking hands; places, with a map; trading, with coins and a shop; the past, with an old sepia photo) and our class big-question card",
    teach:
      "Every big question is about something. We have four topic boards. The people-and-rules board has two people shaking hands; questions about how people get along and the rules we follow go there. The places board has a map; questions about where things are go there. The trading board has coins and a shop; questions about buying, selling and money go there. The past board has an old photo; questions about long ago go there. Our class big question is: why do we have a quiet rule in the library? That question is about people and the rules we follow, so I put it on the shaking-hands board. Then I find a picture that goes with it: a child whispering in the library.",
    guided: {
      prompt: "Our class big question is: how do we get from school to the park? Which topic board does this question belong on?",
      choices: ["The trading board with coins", "The places board with the map", "The past board with the old photo"],
      correct: 1,
      hint: "The question is asking about where something is and how to get there.",
    },
    practice: {
      prompt: "Here is a new class question: what did our town look like when our grandparents were children? Which board does it go on?",
      choices: ["The people-and-rules board", "The places board", "The past board"],
      correct: 2,
    },
    sort: {
      prompt: "Match each class big question to the topic board it belongs on.",
      pairs: [
        ["Why do we have a quiet rule in the library?", "People and rules"],
        ["How do we get from school to the park?", "Places"],
        ["How does the fruit stand decide what to charge?", "Trading"],
        ["What did our town look like long ago?", "The past"],
      ],
    },
    check: {
      prompt: "Our big question this week is: how does the fruit stand decide what to charge for an apple? Which picture goes with this question's topic?",
      choices: ["A child handing coins to a shopkeeper", "A map of our street", "An old photo of a horse and wagon"],
      correct: 0,
    },
    reteach:
      "Let's listen for the clue words. I will say the question slowly, and you catch the clue. Why do we have a quiet rule in the library? Did you hear rule? Rules are about people getting along. Tap the shaking-hands board. How do we get to the park? Did you hear get to? That is about a place. Tap the map board. What did our town look like long ago? Long ago means the past. Tap the old photo board. What does the apple cost? Cost means trading. Tap the coins board. Now you listen to one more question and tap the board with its clue.",
    transfer: {
      setting: "at the welcome board",
      prompt: "A visitor leaves a question on the welcome board: how do the people in our neighborhood decide where to put a new stop sign? Which topic board fits it, and which picture goes with it?",
      choices: ["The places board, with a picture of a globe", "The people-and-rules board, with a picture of neighbors at a meeting", "The past board, with a picture of a candle"],
      correct: 1,
    },
    show: {
      prompt: "Here is our class big question: why do we have a quiet rule in the library? Put it on the topic board it belongs to and point to a picture that goes with that topic. Which answer is correct?",
      choices: ["On the places board, pointing to a map", "On the trading board, pointing to coins", "On the people-and-rules board, pointing to a child whispering in the library"],
      correct: 2,
      rubric: {
        what: "selected the topic board a class compelling question belongs to and pointed to a picture that goes with that topic",
        notYet: "Places the question on any board and points to a picture unrelated to it.",
        partly: "Finds the right board after the adult repeats the question's clue word and then points to a matching picture.",
        yes: "Places the question on the right topic board and points to a fitting picture without any clue from the adult.",
      },
    },
  },
  "c3.k2.d1.q3": {
    materials: "a small-question card (what does our class fish need every day), fact cards (food flakes, clean water, a filter, the slide is red, the bus is yellow) and a does-not-belong tray",
    teach:
      "In our class project, we have small questions that help us learn. Our small question today is: what does our class fish need every day? Here are some fact cards. This card shows a pinch of food flakes. Does that fact help with our fish question? Yes, the fish eats flakes every day, so I keep it with the question. This card shows the red slide. Does that fact help with the fish question? No, it is about the playground, so I set it aside on the does-not-belong tray. I check every card: does this fact help answer the small question, or is it about something else? And I also think about what we already know: we feed the fish every morning, so that is one fact we already have.",
    guided: {
      prompt: "Our small question is: what does our class fish need every day? Here is a card showing clean water being poured into the tank. Where does this fact card go?",
      choices: ["With the fish question, because fish need clean water", "On the does-not-belong tray", "In the trash"],
      correct: 0,
      hint: "Think about the fish tank. Does clean water matter for the fish every day?",
    },
    practice: {
      prompt: "Still working on the fish question. Here is a card that shows the yellow school bus. Where does the school bus card belong?",
      choices: ["With the fish question", "On the does-not-belong tray", "Under the tank"],
      correct: 1,
    },
    sort: {
      prompt: "Match each fact card to the small question it belongs with, or to the set-aside tray.",
      pairs: [
        ["Pinch of food flakes", "Fish question"],
        ["Clean water in the tank", "Fish question"],
        ["Red slide on the playground", "Does-not-belong tray"],
        ["Yellow school bus", "Does-not-belong tray"],
      ],
    },
    check: {
      prompt: "Think about what our class already knows about the fish. Which of these is one fact we already know that helps with the small question?",
      choices: ["The fish likes to read books", "We feed the fish flakes every morning", "The fish rides the bus to school"],
      correct: 1,
    },
    reteach:
      "Let's hold the question in one hand and a fact card in the other. Left hand: what does the fish need every day? Right hand: the food flakes card. Bring your hands together. Does food help the fish live? Yes, hands stay together, card goes with the question. Right hand: the red slide card. Bring your hands together. Does the slide help the fish? No, hands come apart, card goes on the tray. Say: belongs or not. Now you hold the question and try the filter card: does it help the fish live? Together or apart?",
    transfer: {
      setting: "at the class garden",
      prompt: "Our new small question is: what do the bean plants need to grow? Here are three cards: sunshine on the beds, a watering can, and a stack of library books. Which card does not belong with the bean question?",
      choices: ["The sunshine card", "The watering can card", "The library books card"],
      correct: 2,
    },
    show: {
      prompt: "Here is our small question about the class fish and five fact cards. Keep the ones that belong, set aside the ones that do not, and tell me one thing we already know about the fish. Which answer shows the skill?",
      choices: ["Flakes, water and filter kept; slide and bus set aside; then saying we feed it each morning", "All five cards kept; then saying the slide is red", "Slide and bus kept; flakes, water and filter set aside; then saying nothing"],
      correct: 0,
      rubric: {
        what: "picked the fact cards that belong with a supporting question, set aside the ones that do not, and told one fact the class already knows",
        notYet: "Keeps every card or sets them all aside, and does not offer a known fact about the question.",
        partly: "Sorts the cards with one mix-up and names a known fact after the adult reminds them of the morning routine.",
        yes: "Sorts every fact card correctly and tells or shows one fact the class already knows about the question without prompting.",
      },
    },
  },
  "c3.k2.d1.q4": {
    materials: "a class chart with the big question at the top (how do helpers keep our school safe), small-question cards with pictures, a helps pile and a different-topic pile",
    teach:
      "A big question is too big to answer all at once, so we use small questions to help. Our big question is at the top of the chart: how do helpers keep our school safe? Here are small-question cards. This one asks what the crossing guard does at the street. That is about a helper keeping us safe, so it helps our big question. I put it under the big question on the chart. This one asks what color the slide is. That is a fine question, but it is not about helpers keeping us safe, so it goes on the different-topic pile. For each small card, I ask: does answering this help us answer the big one?",
    guided: {
      prompt: "Our big question is how helpers keep our school safe. Here is a small question card: why does the nurse check our temperature? Which pile does it go on?",
      choices: ["The helps-our-big-question pile", "The different-topic pile", "Neither pile"],
      correct: 0,
      hint: "Is the nurse a helper? Does checking temperature keep kids healthy and safe?",
    },
    practice: {
      prompt: "Still thinking about how helpers keep our school safe. Here is a small question: what is the name of our class fish? Where does it go?",
      choices: ["Under the big question on the chart", "On the helps pile", "On the different-topic pile"],
      correct: 2,
    },
    sort: {
      prompt: "Match each small question card to the pile it belongs on for our big question about helpers keeping school safe.",
      pairs: [
        ["What does the crossing guard do at the street?", "Helps our big question"],
        ["Why does the custodian salt the icy steps?", "Helps our big question"],
        ["What color is the slide?", "Different topic"],
        ["How many fish are in the tank?", "Different topic"],
      ],
    },
    check: {
      prompt: "A friend wants to put the card asking what the bus driver does when kids stand up under our big question on the chart. Does that small question help answer how helpers keep our school safe?",
      choices: ["No, buses are a different topic", "Yes, the bus driver is a helper keeping kids safe", "Only if the bus is yellow"],
      correct: 1,
    },
    reteach:
      "Let's make the big question a house and the small questions its windows. The roof says: how do helpers keep our school safe? A small question is a window only if you can see a helper and safety through it. Hold the crossing guard card up to the house. Do you see a helper keeping kids safe? Yes, it is a window. Tape it under the roof. Hold the slide color card up. A helper? Safety? No, so it is not a window. Set it on the other pile. Now you hold up the nurse card and tell me: window or not?",
    transfer: {
      setting: "at the project wall",
      prompt: "A new big question is on the project wall: how does food get to our lunchroom? Which small question card helps answer it?",
      choices: ["Who drives the truck that brings the milk?", "What is the tallest animal at the zoo?", "Why is the sky blue?"],
      correct: 0,
    },
    show: {
      prompt: "Sort these four small-question cards into the helps pile and the different-topic pile for our big question about helpers keeping school safe, then tape the helping ones under the big question on the chart. Which answer is right?",
      choices: ["Crossing guard and nurse cards under the big question; slide color and fish name on the different-topic pile", "All four cards taped under the big question", "Slide color and fish name under the big question; crossing guard and nurse on the different-topic pile"],
      correct: 0,
      rubric: {
        what: "sorted question cards into helps-our-big-question and different-topic piles and placed the supporting ones under the big question on the class chart",
        notYet: "Puts all cards in one pile or tapes every card under the big question without sorting.",
        partly: "Sorts with one mix-up and places cards on the chart after the adult rereads the big question aloud.",
        yes: "Sorts all cards correctly and places the supporting ones under the big question with no rereading needed.",
      },
    },
  },
  "c3.k2.d1.q5": {
    materials: "four source cards (a map, an old photo, a nonfiction book, and a picture of asking a grown-up) and question cards with pictures",
    teach:
      "Different questions need different kinds of clues to answer them. We call a clue a source. Here are four source cards. A map shows where things are, so it answers where questions. An old photo shows how things looked long ago, so it answers long-ago questions. A book has facts about animals and the world, so it answers what-is-true questions about things. Asking a grown-up gets us answers about that person's own job or life. If our question is where the nurse's office is, I pick the map card, because a map shows where. If the question is what our school looked like long ago, I pick the old photo. I match the question to the source that can really answer it.",
    guided: {
      prompt: "Our class question is: where is the nurse's office in our school? Which source card will help us find the answer?",
      choices: ["The old photo card", "The map card", "The book about bees"],
      correct: 1,
      hint: "The question starts with where. Which source shows where places are?",
    },
    practice: {
      prompt: "Now the question is: what did our school look like when it was first built, long ago? Which source do you pick?",
      choices: ["The old photo of the school", "The map of today's school", "Asking a classmate"],
      correct: 0,
    },
    sort: {
      prompt: "Match each question card to the source card that can answer it.",
      pairs: [
        ["Where is the nurse's office?", "Map"],
        ["What did our school look like long ago?", "Old photo"],
        ["What do bees eat?", "Nonfiction book"],
        ["What does our bus driver do all day?", "Ask the bus driver"],
      ],
    },
    check: {
      prompt: "The class wants to know what the bus driver does all day. Which source is most helpful, and why?",
      choices: ["A map, because the bus drives on roads", "An old photo, because buses are old", "Asking the bus driver, because they know their own job best"],
      correct: 2,
    },
    reteach:
      "Let's test each source like a key in a lock. Our question is: where is the nurse's office? Try the book key. Does a bee book show our hallway? No, it does not open. Try the old photo key. Does it show where the nurse is today? No. Try the map key. Does the map show rooms and where they are? Yes, click, the lock opens. The map is the source for where questions. Now you try the keys on this question: what did kids wear to school long ago? Which key opens it?",
    transfer: {
      setting: "in the library",
      prompt: "In the library, a friend wonders how many legs a spider has. Which source would help, and why does it help?",
      choices: ["A map, because spiders live in places", "A nonfiction book about spiders, because it has facts about animals", "An old photo of the school, because it is old"],
      correct: 1,
    },
    show: {
      prompt: "Match the four question cards to the four source cards. Then pick the source for our class question about where the lost-and-found box is, and tell me why it helps. Which answer shows the skill?",
      choices: ["All four matched, then picking the map and saying it shows where things are", "All four matched, then picking the old photo and saying it is pretty", "Cards left in a pile, then picking the book"],
      correct: 0,
      rubric: {
        what: "matched question cards to the source cards that can answer them and picked a helpful source for the class question with a reason",
        notYet: "Pairs questions and sources at random and picks a favorite source without a reason.",
        partly: "Matches most pairs and chooses the right source for the class question after the adult repeats the question word.",
        yes: "Matches all pairs and picks the fitting source for the class question, telling or showing why it will help, without prompting.",
      },
    },
  },
  "c3.k2.d2.civ.10": {
    materials: "two snack-choice pictures (apple slices and banana), name clips for each child, and a same-or-different card with matching and mismatched circles",
    teach:
      "When our class has a question, everyone gets to have their own idea, and ideas can be the same or different. Our class question is: which snack should we have on Friday, apple slices or banana? I think about what I want. I want apple slices, so I clip my name under the apple. Then I look at my friend Ana's clip. She put hers under the banana. My idea is apple and her idea is banana, so our ideas are different. I point to the mismatched circles. Now I look at Leo's clip. His is under the apple too. Leo and I have the same idea. I point to the matching circles. Different is okay; everyone gets their own idea.",
    guided: {
      prompt: "You clipped your name under the apple slices. Your friend Ana clipped hers under the banana. Are your ideas the same or different?",
      choices: ["Different, because one is apple and one is banana", "The same, because both are fruit", "Nobody can tell"],
      correct: 0,
      hint: "Look at the two clips. Are they under the same picture?",
    },
    practice: {
      prompt: "Leo and Priya both clipped their names under the banana picture. Which side of the same-or-different card do you point to for Leo and Priya?",
      choices: ["The mismatched circles for different", "The matching circles for the same", "Neither side"],
      correct: 1,
    },
    sort: {
      prompt: "Match each pair of friends' choices to same or different.",
      pairs: [
        ["Both clipped under the apple", "Same idea"],
        ["One under apple, one under banana", "Different ideas"],
        ["Both clipped under the banana", "Same idea"],
      ],
    },
    check: {
      prompt: "In the story, Kai and Sofia both want to play outside, but Kai wants tag and Sofia wants hopscotch. Which thing do they see differently?",
      choices: ["Whether to play outside", "Which game to play", "Whether to go home"],
      correct: 1,
    },
    reteach:
      "Let's use our two hands as two friends. Make your left hand my hand and your right hand your hand. If we both want apple, make both hands point to the apple picture. They point the same way; that is the same idea. Now I want banana and you want apple. Point one hand at each picture. They point different ways; that is a different idea. Say it: same or different. Now you tell me what you want for snack, I will tell you mine, and we will point our hands and say same or different.",
    transfer: {
      setting: "at the lunch table",
      prompt: "At lunch, two friends agree that they both love the playground, but one wants to swing and the other wants to dig in the sand. Which answer names what they agree on and what they see differently?",
      choices: ["They agree on loving the playground and see swinging or digging differently", "They agree on swinging and see the playground differently", "They agree on nothing and see everything the same"],
      correct: 0,
    },
    show: {
      prompt: "Clip your name under your snack choice and tell me your idea. Then look at a classmate's clip, tell me their idea, and point to same or different on the card. Which answer shows the skill?",
      choices: ["Stating your own pick and the classmate's pick, then pointing to same or different correctly", "Clipping your name and walking away", "Stating only the classmate's pick and pointing to the same side every time"],
      correct: 0,
      rubric: {
        what: "stated their own preference and a classmate's and showed whether the two match, and pointed to one agreement and one difference in a story or vote",
        notYet: "Clips a name without saying a preference, or points to one side of the card without looking at the clips.",
        partly: "Names both preferences and chooses same or different after the adult points to the two clips side by side.",
        yes: "Names both preferences, says same or different correctly on their own, and finds one agreement and one difference in the story.",
      },
    },
  },
  "c3.k2.d2.civ.11": {
    materials: "a class decision chart with three step pictures (list choices, everyone votes, count votes), choice pictures for the class walk (garden or gym), and vote dots",
    teach:
      "Sometimes the whole class has to pick one thing together. Today we decide where to go for our class walk: the garden or the gym. We use steps so it is fair. Step one: list the choices. I put the garden picture and the gym picture on the chart. Step two: everyone votes. Each person puts one dot under the picture they want. You can also suggest a choice before we vote, like the library. Step three: count the votes. We count the dots under each picture. The one with more dots is what the class decided. Then I point to it and say: the class decided to walk to the garden. We all go together, even the people who voted for the gym.",
    guided: {
      prompt: "We are starting our class decision about where to walk. Which step comes first?",
      choices: ["Count the votes", "List the choices on the chart", "Go on the walk"],
      correct: 1,
      hint: "Before anyone can vote, what do they need to see on the chart?",
    },
    practice: {
      prompt: "Everyone has voted. We counted twelve dots under the garden and eight dots under the gym. What did the class decide?",
      choices: ["To walk to the garden", "To walk to the gym", "To stay inside"],
      correct: 0,
    },
    sort: {
      prompt: "Match each picture on the decision chart to the step it shows.",
      pairs: [
        ["Pictures of the garden and gym put on the chart", "List the choices"],
        ["Each child putting one dot under a picture", "Everyone votes"],
        ["Counting the dots under each picture", "Count the votes"],
      ],
    },
    check: {
      prompt: "A friend asks how our class decided to walk to the garden. Which of these is one step we used to decide together?",
      choices: ["The teacher picked without asking", "We counted the dots under each picture", "The tallest child chose"],
      correct: 1,
    },
    reteach:
      "Let's decide something tiny together, just you and me and two puppets. Step one, list: I put a red crayon and a blue crayon on the table. Step two, vote: you put a dot by one, I put a dot by one, each puppet puts a dot. Step three, count: one, two, three by blue, one by red. Blue has more, so we decided blue. Point to the blue crayon and say: we decided blue. We did three steps: list, vote, count. Now you tell me which step we did first by pointing to its picture on the chart.",
    transfer: {
      setting: "at the family table",
      prompt: "A family is deciding what to cook for dinner together. They write soup and noodles on a paper, each person makes a mark by one, and they count the marks. Which part shows a step the family used to decide together?",
      choices: ["Counting the marks by soup and by noodles", "One person cooking alone without asking", "Eating whatever is already in the fridge"],
      correct: 0,
    },
    show: {
      prompt: "Take part in our class decision about the walk: suggest a choice or vote with your dot. When the votes are counted, point to what the class decided and show me one step we used. Which answer shows the skill?",
      choices: ["Placing one dot, pointing to the picture with more dots, and pointing to the count-votes step", "Placing dots under both pictures and pointing to your own choice", "Watching without voting and pointing to the door"],
      correct: 0,
      rubric: {
        what: "took part in a class decision by suggesting or voting, pointed to what the class decided, and showed one step the class used to decide together",
        notYet: "Watches the decision without placing a dot and cannot point to what the class chose or how.",
        partly: "Votes with a dot and points to the class decision, naming a step only after the adult points at the chart.",
        yes: "Votes or suggests a choice, points to what the class decided, and shows a step like listing or counting on their own.",
      },
    },
  },
  "c3.k2.d2.civ.12": {
    materials: "four public-place boards (library, school bus, playground, street crossing) and rule cards with pictures (quiet voices, stay seated, wait your turn at the slide, wait for the walk signal)",
    teach:
      "Different public places have different rules, because different things keep people safe and happy there. Look at the library board. In the library, people use quiet voices so everyone can read. The quiet-voices card goes on the library board. On the school bus, people stay seated so nobody falls when the bus turns. The stay-seated card goes on the bus board. On the playground, people wait their turn at the slide so nobody crashes. At the street crossing, people wait for the walk signal before stepping off the curb. To follow a rule, people do something you can see: at the crossing, they wait on the curb and watch or listen for the signal until it says walk.",
    guided: {
      prompt: "Here is the rule card that shows a finger over lips for quiet voices. Which public place board does this rule belong on?",
      choices: ["The playground board", "The library board", "The street crossing board"],
      correct: 1,
      hint: "Where do people read and need it to be quiet?",
    },
    practice: {
      prompt: "This rule card shows a child sitting with their back against the seat and feet on the floor while the vehicle moves. Which place does the stay-seated rule go with?",
      choices: ["The school bus board", "The library board", "The playground board"],
      correct: 0,
    },
    sort: {
      prompt: "Match each rule card to the public place where people follow it.",
      pairs: [
        ["Quiet voices", "Library"],
        ["Stay seated while moving", "School bus"],
        ["Wait your turn at the slide", "Playground"],
        ["Wait for the walk signal", "Street crossing"],
      ],
    },
    check: {
      prompt: "At the street crossing, the signal shows a red hand. What do people do to follow the wait-for-the-walk-signal rule?",
      choices: ["Run across before the cars come", "Wait on the curb until the signal changes to walk", "Close their eyes and step off"],
      correct: 1,
    },
    reteach:
      "Let's visit each place with our bodies. We are in the library. Put a finger over your lips and whisper hello. That is how people follow the quiet-voices rule. Now we are on the bus. Sit down on the seat and stay there while the bus moves. That is stay seated. Now we are at the slide. Stand behind me in line and wait. That is wait your turn. Now we are at the crossing. Stop at the curb, look at the signal, wait for the walking person to light up. Each place has its own move. Now you show me the move for the bus.",
    transfer: {
      setting: "at the grocery store",
      prompt: "At the grocery store there is a rule: walk next to your grown-up and keep the cart in the aisle. Which picture shows someone following that rule?",
      choices: ["A child racing a cart down the aisle alone", "A child walking beside a grown-up with a hand on the cart", "A child climbing the shelves to reach cereal"],
      correct: 1,
    },
    show: {
      prompt: "Sort the four rule cards onto the library, bus, playground and crossing boards. Then show me or tell me what people do to follow the rule at the street crossing. Which answer shows the skill?",
      choices: ["Each rule on its place board, then showing waiting at the curb, watching or listening for the signal", "All four rules on the library board, then showing running across", "Rules on the wrong boards, then shrugging"],
      correct: 0,
      rubric: {
        what: "sorted rule cards to the public place where each applies and showed or told what people do to follow one rule in a public place",
        notYet: "Places rule cards without connecting them to a place and does not show an action for following a rule.",
        partly: "Sorts three of four rules correctly and shows the crossing action after the adult asks what people do at the curb.",
        yes: "Sorts all four rules to their places and shows or tells the waiting-at-the-curb action without prompting.",
      },
    },
  },
};
