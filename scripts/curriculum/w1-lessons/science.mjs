/**
 * K12-9 Wave 1 authored skill-lesson source: Science (Grades 1–2, 28 skills).
 *
 * Hands-on NGSS inquiry lessons for Spark covering science practices,
 * earth & space science, life science, and physical science.
 */

export const lessons = {
  // =========================================================================
  // GRADE 1 SCIENCE (13 skills)
  // =========================================================================

  "aivo.science.1.chart-change-over-time": {
    materials: "two-column picture charts, sprouted bean cups, and picture stickers",
    teach:
      "Scientists notice how things look at two different times, like morning and afternoon or Monday and Friday. To keep our observations clear, we use a two-column chart: one side says Changed and the other side says Stayed the Same. Look closely at our classroom bean cup from Monday and today. The plastic cup and damp paper towel stayed the same, while a green sprout popped out of the seed and grew taller, so that goes in the Changed column.",
    guided: {
      prompt:
        "On Monday a cup held soil, a blue label, and one small seed. On Friday a tiny green stem poked through the soil while the blue label was still taped on. Which item belongs in the Changed column?",
      choices: [
        "The tiny green stem poking up",
        "The blue label taped on the cup",
        "The plastic cup sitting on the tray",
      ],
      correct: 0,
      hint: "Look for the part that was not there on Monday but appeared by Friday.",
    },
    practice: {
      prompt:
        "Maya placed an ice cube on a metal tray at 9:00 and looked again at 9:30. By 9:30 there was a puddle of water on the same shiny metal tray. Which observation belongs under Stayed the Same?",
      choices: [
        "The ice melted into a clear puddle",
        "The shiny metal tray holding the water",
        "The cold frozen block disappeared",
      ],
      correct: 1,
    },
    sort: {
      prompt:
        "At sunrise our playground had a wet slide and a red bench. By afternoon the slide was dry and warm while the red bench and tall oak trunk looked just as before. Sort each observation onto the two-column chart.",
      pairs: [
        ["The wet slide dried in the sun", "Changed"],
        ["The slide felt warm instead of cool", "Changed"],
        ["The red bench stayed near the gate", "Stayed the same"],
        ["The oak trunk stood in the same spot", "Stayed the same"],
      ],
    },
    check: {
      prompt:
        "A class watched a caterpillar in a jar on Tuesday and again on Sunday. On Sunday a green chrysalis hung from the twig inside the same glass jar with the same mesh lid. Which chart pair is recorded accurately?",
      choices: [
        "Changed: glass jar; Stayed the same: green chrysalis",
        "Changed: mesh lid; Stayed the same: crawling caterpillar",
        "Changed: caterpillar formed a chrysalis; Stayed the same: glass jar and twig",
      ],
      correct: 2,
    },
    reteach:
      "Let us try a simple two-time look right at our science table with a sliced apple. Right after we cut it, the white flesh is crisp and the brown skin rings the outside. After lunch, the brown skin still rings the edge, so we draw skin under Stayed the Same. The inside turned light tan and soft, so we draw the tan inside under Changed. Checking one part at a time makes both columns easy to fill.",
    transfer: {
      setting: "home kitchen window",
      prompt:
        "Before school, Leo saw a full glass of water beside a yellow coaster on the sunny kitchen windowsill. Three days later, the water line was lower while the yellow coaster sat in the exact same spot. How should Leo chart what he saw?",
      choices: [
        "Put the yellow coaster in Changed and the water line in Stayed the Same",
        "Put the lower water level in Changed and the yellow coaster in Stayed the Same",
        "Put both the water level and the glass shape in Changed",
      ],
      correct: 1,
    },
    show: {
      prompt:
        "You check the schoolyard puddle at morning recess and again after lunch. In the morning the puddle was wide and covered the chalk circle; after lunch it shrank to a small ring while the gray sidewalk cracks stayed put. Which two-column note shows both sides accurately?",
      choices: [
        "Changed: the puddle shrank smaller; Stayed the same: the gray sidewalk cracks",
        "Changed: the gray sidewalk cracks moved; Stayed the same: the wide puddle",
        "Changed: the chalk circle grew wide; Stayed the same: the puddle depth",
      ],
      correct: 0,
      rubric: {
        what: "Record one observed change and one unchanged feature from two times on a two-column chart",
        notYet: "Names or marks features from only one time or places both items in the same column without comparing.",
        partly: "Identifies either a change or an unchanged feature accurately, needing one prompt to place the second column.",
        yes: "Accurately places one observed change in the Changed column and one unchanged detail in the Stayed the Same column.",
      },
    },
  },

  "aivo.science.1.measure-nonstandard-units": {
    materials: "same-size silver paper clips, unsharpened pencils, glue sticks, and tally strips",
    teach:
      "We can measure how long classroom objects are using same-size units like silver paper clips. Place the first paper clip right at one end of the object, then lay each next clip tip-to-tip in a straight line with no gaps and no overlaps. Count how many clips reach the other end and write down your count. Then measure the very same object a second time to check that your two counts match.",
    guided: {
      prompt:
        "Noah wants to measure a crayon with silver paper clips. How should he place the clips along the crayon so his count is trustworthy?",
      choices: [
        "Leave small spaces between the clips to cover the whole crayon",
        "Line same-size clips end-to-end with no gaps and no overlaps",
        "Mix big clips and tiny clips together until they reach the tip",
      ],
      correct: 1,
      hint: "Think about keeping every clip the same size and touching tip-to-tip.",
    },
    practice: {
      prompt:
        "Priya measured her glue stick with small paper clips and got 4 clips. She measured a second time and got 5 clips because one clip was crooked and two overlapped. What should Priya do next?",
      choices: [
        "Write down 9 clips by adding both tries together",
        "Pick a shorter glue stick so the number is smaller",
        "Straighten the clips end-to-end with no overlap and measure again to check",
      ],
      correct: 2,
    },
    sort: {
      prompt:
        "Four students lined up snap cubes to measure a bookmark. Sort each habit into Gives an accurate count or Makes the count off.",
      pairs: [
        ["Starting right at the edge of the bookmark", "Gives an accurate count"],
        ["Using cubes that are all the exact same size", "Gives an accurate count"],
        ["Leaving finger-wide gaps between cubes", "Makes the count off"],
        ["Stacking two cubes on top of each other", "Makes the count off"],
      ],
    },
    check: {
      prompt:
        "Sam laid 6 identical paper clips along a paintbrush with zero gaps. When he checked a second time, he lined the same clips up neatly and counted 6 again. What do the two matching counts show?",
      choices: [
        "The paintbrush length was measured carefully and repeats at 6 paper clips",
        "The paintbrush grew longer between the first count and the second count",
        "Sam needs to switch to buttons because two tries cannot match",
      ],
      correct: 0,
    },
    reteach:
      "Picture a tiny train made of matching paper clips pulling up beside a marker. Every train car must hook right onto the car in front—never leaving an empty space on the track and never climbing on top of another car. Start the first clip right at the marker cap and stop at the flat end. Count each car once, write the number, then check the train a second time to make sure the count stays steady.",
    transfer: {
      setting: "art table supply box",
      prompt:
        "At the art table, Tessa measures a paintbrush handle using same-size wooden craft beads and writes 7 beads. Her partner wants to verify the measurement. Which step best checks Tessa's work?",
      choices: [
        "Guess whether 7 sounds like a nice number for a brush",
        "Use much larger foam blocks instead of the wooden beads",
        "Line up the same-size wooden beads end-to-end again and compare the new count to 7",
      ],
      correct: 2,
    },
    show: {
      prompt:
        "You measure a classroom eraser with identical paper clips. Your first count is 3 clips, and your careful second count with the same clips lined straight end-to-end is also 3 clips. Which statement shows a complete measurement check?",
      choices: [
        "I used giant clips on the second try and got a brand-new number",
        "I lined up same-size clips with no gaps, recorded 3, and checked again to confirm 3",
        "I started in the middle of the eraser so I only had to count once",
      ],
      correct: 1,
      rubric: {
        what: "Measure an object end-to-end with identical nonstandard units and repeat to verify the count",
        notYet: "Places units with noticeable gaps, overlaps, or mixed sizes and records without rechecking.",
        partly: "Lines up same-size units cleanly on one try, needing a cue to repeat the measurement and check for a match.",
        yes: "Lines up same-size units end-to-end without gaps or overlaps, records the count, and repeats to confirm matching counts.",
      },
    },
  },

  "aivo.science.1.model-a-real-thing": {
    materials: "unit blocks, blank classroom map mats, clay, and sticky-note labels",
    teach:
      "A science model is a smaller drawing or build that stands for a real place or object so we can study it up close. If we build a model of our classroom on a tray, a blue block can stand for the reading rug, a flat tile can stand for the door, and small cubes can stand for tables. A good model lets you point to every piece and tell a friend exactly what real thing it represents.",
    guided: {
      prompt:
        "Our class builds a tray model of the classroom. We put a green rectangle by the wall where the real whiteboard hangs. What does the green rectangle stand for?",
      choices: [
        "The playground swings outside",
        "The hallway water fountain",
        "The real whiteboard on the classroom wall",
      ],
      correct: 2,
      hint: "Match the model piece to the real classroom object in that exact spot.",
    },
    practice: {
      prompt:
        "Eli draws a map model of his bedroom showing a rectangle for his bed, a circle for his round rug, and a small square for his nightstand. A friend points to the circle on Eli's paper. What real thing does it show?",
      choices: [
        "Eli's round bedroom rug",
        "Eli's tall wooden bookshelf",
        "Eli's rectangular window frame",
      ],
      correct: 0,
    },
    sort: {
      prompt:
        "Devon built a clay-and-block model of the school garden. Match each piece in Devon's model to the real garden part it stands for.",
      pairs: [
        ["Long brown craft stick path", "The dirt walkway"],
        ["Three tiny green pompoms", "The lettuce plants"],
        ["Blue paper oval on the edge", "The watering pond"],
        ["Short toothpicks lined in a row", "The wooden border fence"],
      ],
    },
    check: {
      prompt:
        "Why is it helpful for a student to label or point to each part of a classroom map model when sharing it with a partner?",
      choices: [
        "So the model turns into the same full size as the real room",
        "So the partner knows what real classroom object each shape stands for",
        "So nobody has to look at the real classroom ever again",
      ],
      correct: 1,
    },
    reteach:
      "Think of a toy firetruck or a picture map of a zoo. You cannot fit a whole zoo onto your desk, so a map uses small pictures to stand for real places—a blue wavy shape for the penguin pool and a green patch for the giraffe yard. When you build your own model, pick one clear shape for each real thing, put it in the matching place, and point from the model piece to the real object.",
    transfer: {
      setting: "school playground map",
      prompt:
        "To show a new classmate where everything is on the playground, Ava makes a flat sand-tray model with a curved pipe cleaner, two wooden pegs, and a wide cardboard square. Which explanation connects Ava's model clearly to the real playground?",
      choices: [
        "The curved pipe cleaner stands for the twisty slide, the pegs stand for the swings, and the square stands for the sandbox",
        "The tray holds real playground dirt so it does not stand for anything else",
        "The shapes are just decorations and do not match where playground equipment sits",
      ],
      correct: 0,
    },
    show: {
      prompt:
        "You build a desk-top model of the class library corner using a folded cloth for the cozy rug, three upright dominoes for the bookshelves, and a button for the reading lamp. How do you show that your model represents the real corner?",
      choices: [
        "Hide the real library corner behind a curtain while talking",
        "Stack the cloth, dominoes, and button into one tower without naming parts",
        "Point to each model piece in turn and name the real library item it stands for",
      ],
      correct: 2,
      rubric: {
        what: "Build or draw a simple model and connect each part to the real object it represents",
        notYet: "Assembles shapes or drawings without yet naming what any part stands for in the real place.",
        partly: "Builds a simple model and matches one piece to a real object, needing prompts to explain the remaining parts.",
        yes: "Builds or draws a clear model and accurately points out the real-world object each model part stands for.",
      },
    },
  },

  "aivo.science.1.sort-testable-questions": {
    materials: "question sorting cards, two sorting mats, magnifying glasses, and picture books",
    teach:
      "Curious scientists ask lots of great questions, and we answer them in different ways. Some questions are testable right in our classroom because we can observe, measure, or try a safe experiment—like seeing whether a wooden block floats in a tub of water. Other questions cannot be tested at our table, such as what dinosaurs ate millions of years ago or how far away the moon is, so we look those up in a trusted science book or ask an adult.",
    guided: {
      prompt:
        "Our class pulls two question cards from a basket. Which question can we answer right now by trying a safe classroom test?",
      choices: [
        "Does a metal spoon sink or float in our tub of water?",
        "What year was the very first telescope invented?",
        "How many stars exist in the entire galaxy?",
      ],
      correct: 0,
      hint: "Pick the question where you can use real water and an object on your table to see what happens.",
    },
    practice: {
      prompt:
        "Liam asks, 'What did wooly mammoths eat during the Ice Age?' How should the class sort Liam's question card?",
      choices: [
        "We can try it on the playground with a ruler",
        "We can observe it in our classroom fish tank",
        "We need a science book or an adult to find out",
      ],
      correct: 2,
    },
    sort: {
      prompt:
        "Sort these four classroom question cards into We can observe or try it or We need a book or an adult.",
      pairs: [
        ["Which paper towel soaks up more water drops?", "We can observe or try it"],
        ["Does a magnet pull a plastic cap?", "We can observe or try it"],
        ["How deep is the deepest ocean trench on Earth?", "We need a book or an adult"],
        ["What is the name of the tallest volcano on Mars?", "We need a book or an adult"],
      ],
    },
    check: {
      prompt:
        "Mia chose the testable question, 'Which ball bounces higher on our gym floor—a tennis ball or a foam ball?' What could the class actually do to answer it?",
      choices: [
        "Ask a librarian to guess which ball is brighter yellow",
        "Drop both balls from the same height onto the floor and observe which bounces higher",
        "Draw a picture of a basketball court from memory",
      ],
      correct: 1,
    },
    reteach:
      "Whenever you hear a science question, ask yourself one helper question: 'Can I use my eyes, ears, hands, or classroom tools right here to find the answer?' If yes—like testing whether ice melts sooner in sun or shade—put the card in our Try or Observe pile. If the thing is too far away, happened long ago, or is unsafe to touch—like inside a volcano—put that card in our Book or Adult pile. Both kinds of questions are wonderful; they just use different tools.",
    transfer: {
      setting: "rainy recess window",
      prompt:
        "Watching rain outside the window, Jade wonders two things: 'Do big raindrops roll down the glass in crooked paths?' and 'Where is the rainiest city in the whole world?' Which sorting choice puts each question in the right group?",
      choices: [
        "Both questions can be tested with a classroom cup of water",
        "Both questions must be answered only by reading a world atlas",
        "Watch the glass for raindrop paths, and use a book or adult for the rainiest city",
      ],
      correct: 2,
    },
    show: {
      prompt:
        "Your group has the testable question: 'Do pill bugs move toward damp soil or dry soil in a tray?' Which plan shows how the class can answer this question by observing?",
      choices: [
        "Set damp soil on one side of a tray, dry soil on the other, gently place pill bugs in the middle, and observe where they go",
        "Read a comic book about giant space beetles instead of looking at real pill bugs",
        "Vote by raising hands on which soil sounds nicer without checking the tray",
      ],
      correct: 0,
      rubric: {
        what: "Sort testable versus lookup questions and describe a simple way to test a testable question",
        notYet: "Places testable and lookup questions randomly or suggests guessing instead of observing.",
        partly: "Sorts most question cards into the right groups, needing a cue to describe how to test one question.",
        yes: "Accurately sorts questions into testable and book-or-adult groups and tells how to observe or try a testable question.",
      },
    },
  },

  "ngss.1-ess1-1": {
    materials: "sky-journal picture strips, yellow sun disks, crescent and full moon cards, and star stickers",
    teach:
      "If you step outside and observe the sky day after day, you discover patterns that repeat like clockwork. Each morning the sun appears low in the east, climbs higher by lunchtime, and sets low in the west every evening. When the sun goes down and the sky grows dark, stars become visible night after night. Even the moon follows a steady repeating cycle of shapes—and sometimes you can spot the moon in the daytime sky, too!",
    guided: {
      prompt:
        "Our class recorded the sun's spot above the school roof at morning arrival and again at lunchtime. Where will we predictably see the sun move by late afternoon?",
      choices: [
        "Staying frozen straight overhead until midnight",
        "Lower toward the opposite horizon where it sets in the evening",
        "Jumping backward to the exact morning sunrise spot",
      ],
      correct: 1,
      hint: "Remember the smooth repeating path the sun appears to travel across the sky each day.",
    },
    practice: {
      prompt:
        "Toby kept a sky journal for a full week. He saw bright stars every clear night after sunset, but he could not see stars at noon. Why does this sky pattern repeat each day?",
      choices: [
        "The bright daytime sunlight makes the sky too bright to see the stars until night returns",
        "All the stars vanish from space every morning and are built fresh each evening",
        "Clouds lock the stars behind the playground roof every afternoon",
      ],
      correct: 0,
    },
    sort: {
      prompt:
        "Look at four sky observations from our class sky journal. Sort each observation by when we observe that repeating pattern.",
      pairs: [
        ["The sun rises low in the east sky", "Morning"],
        ["The sun shines high above the playground", "Midday"],
        ["The sun sinks low in the west sky", "Evening"],
        ["Twinkling stars fill the dark sky", "Night"],
      ],
    },
    check: {
      prompt:
        "Aria ordered three picture cards of the sun during one sunny school day: sunrise low on the left, sun high in the middle, and sunset low on the right. What will her sky chart show the very next morning?",
      choices: [
        "The sun staying high in the middle all morning",
        "Stars glowing bright red at breakfast time",
        "The sun rising low in the same morning spot again",
      ],
      correct: 2,
    },
    reteach:
      "Sweep one arm slowly in a big rainbow arc from your left side, up above your head, and down to your right side. That gentle arc shows the sun's repeating daytime path every single day: up in the morning, high at midday, and down in the evening. After the sun sets, night brings a dark sky where stars shine clearly, and the moon's lit shape slowly shifts from a thin crescent to a bright full circle and back again month after month.",
    transfer: {
      setting: "evening family porch",
      prompt:
        "Over four weeks on her porch, Nina draws the moon's shape every few nights: thin sliver, half lit, full bright circle, then half lit again. What should Nina expect to observe next in this repeating pattern?",
      choices: [
        "A thin moon sliver again before the whole cycle repeats",
        "A square-shaped moon with four sharp corners",
        "No moon in the sky for the rest of the year",
      ],
      correct: 0,
    },
    show: {
      prompt:
        "A classmate looks at five days of sky drawings showing morning sunrise, midday high sun, evening sunset, and dark starry night. Which statement best describes what these observations prove?",
      choices: [
        "The sun appears in a brand-new random direction every Tuesday",
        "The sun, moon, and stars follow predictable patterns that repeat over and over",
        "The moon only appears on rainy weekends and never during weekdays",
      ],
      correct: 1,
      rubric: {
        what: "Describe a repeating pattern of the sun, moon, or stars using recorded sky observations",
        notYet: "Names sky objects without yet ordering a repeating sequence or linking observations to a pattern.",
        partly: "Orders part of the sun's daily path or names day and night sky objects, needing a cue to state that the pattern repeats.",
        yes: "Uses sky observations to order and describe a predictable, repeating pattern of the sun, moon, or stars.",
      },
    },
  },

  "ngss.1-ess1-2": {
    materials: "seasonal sunrise-sunset paper strips, colored daylight bars, and four season cards",
    teach:
      "Have you noticed that in winter it is already dark right around dinner, while in summer the sun is still shining while you play outside after dinner? Scientists track sunrise and sunset times across the year to measure how many hours of daylight each season brings. When we line up paper strips showing daylight hours for every month, a clear pattern appears: summer has the longest stretch of daylight, winter has the shortest stretch, and spring and fall sit right in between.",
    guided: {
      prompt:
        "Our class chart shows 15 hours of daylight in June and 9 hours of daylight in December. Which season on our chart has the longest daylight?",
      choices: [
        "Winter, when sunset comes early",
        "Fall, when leaves drop off trees",
        "Summer, when the sun stays up longest",
      ],
      correct: 2,
      hint: "Compare the two numbers on the chart and match the bigger number of hours to its season.",
    },
    practice: {
      prompt:
        "In January, Carlos walks out of after-school club at 5:00 and the streetlights are already glowing in the dark sky. In July at 5:00, the park is still bright and sunny. What pattern does Carlos observe?",
      choices: [
        "There is less daylight in winter and more daylight in summer",
        "Streetlights turn the sun off earlier in July than in January",
        "Every month of the year has the exact same sunset time",
      ],
      correct: 0,
    },
    sort: {
      prompt:
        "Look at four daylight-bar cards recorded across one year. Match each daylight bar to the season it fits best.",
      pairs: [
        ["Longest bright daylight bar (about 15 hours)", "Summer"],
        ["Shortest bright daylight bar (about 9 hours)", "Winter"],
        ["Medium bar getting longer each week", "Spring"],
        ["Medium bar getting shorter each week", "Fall"],
      ],
    },
    check: {
      prompt:
        "A first-grade class colored yellow squares for each hour of daylight: March had 12 squares, June had 15 squares, and December had 9 squares. Which month had the shortest amount of daylight?",
      choices: [
        "June, with 15 yellow squares",
        "December, with 9 yellow squares",
        "March, with 12 yellow squares",
      ],
      correct: 1,
    },
    reteach:
      "Build two yellow block towers side by side to see seasonal daylight with your own eyes. Stack 15 yellow cubes for a summer day in June—that tall tower shows a long sunny day from early sunrise to late sunset. Next to it, stack 9 yellow cubes for a winter day in December—that shorter tower shows fewer hours of daylight. Spring and fall towers stand medium tall at about 12 cubes as daylight grows toward summer and shrinks toward winter.",
    transfer: {
      setting: "evening soccer practice",
      prompt:
        "Coach Dana schedules outdoor 6:30 evening practice without field lights. Using our seasonal daylight chart, during which time of year will the field still have plenty of natural sunlight at 6:30?",
      choices: [
        "Late December during the shortest days of winter",
        "Mid-January when sunset happens before dinner",
        "Mid-June during the long daylight days of summer",
      ],
      correct: 2,
    },
    show: {
      prompt:
        "You compare sunrise-to-sunset records from winter, spring, summer, and fall on a class bar chart. Which conclusion accurately links the amount of daylight to the time of year?",
      choices: [
        "Daylight stays equal to 10 hours in every single season",
        "Daylight is longest in summer, shortest in winter, and medium in spring and fall",
        "Winter brings the longest daylight because snow reflects light",
      ],
      correct: 1,
      rubric: {
        what: "Link recorded daylight hours to seasons and identify when daylight is longest and shortest",
        notYet: "Names a season without yet connecting it to the recorded length of daylight on the chart.",
        partly: "Identifies either the longest or shortest daylight season from the chart, needing a cue to compare across seasons.",
        yes: "Uses daylight records to accurately match seasons with long, short, and medium amounts of daylight.",
      },
    },
  },

  "ngss.1-ls1-1": {
    materials: "nature part picture cards, hook-and-loop strips, cardboard bowls, and craft foam",
    teach:
      "Plants and animals have amazing outer body parts that help them survive, stay safe, and get what they need. A box turtle has a hard domed shell to shield its soft body, a duck has webbed feet to push through water, and burdock seeds have tiny curved hooks that grip onto fur. Engineers study these living designs and copy them to solve human problems—like building hard bike helmets shaped like shells or hook-and-loop shoe straps inspired by sticky burrs!",
    guided: {
      prompt:
        "A turtle's hard outer shell protects its soft body when it bumps into rocks. Which human invention copies that protective shell to solve a safety problem?",
      choices: [
        "A hard bicycle helmet worn over a rider's head",
        "A pair of soft cotton socks for bedtime",
        "A thin paper napkin used at lunchtime",
      ],
      correct: 0,
      hint: "Look for a tough curved cover that keeps a person's head safe from bumps.",
    },
    practice: {
      prompt:
        "Engineers noticed that webbed duck feet push a lot of water backward with each kick. Which piece of gear copies webbed duck feet to help a swimmer move smoothly through a pool?",
      choices: [
        "Heavy rain boots with thick rubber heels",
        "Wide flat swim fins worn on the feet",
        "Pointy ice skates with thin metal blades",
      ],
      correct: 1,
    },
    sort: {
      prompt:
        "Match each plant or animal outer part to the helpful human design that copies how it works.",
      pairs: [
        ["Sticky plant burrs with tiny hooks", "Hook-and-loop shoe straps"],
        ["Waxy lotus leaf that sheds raindrops", "Waterproof rain jacket"],
        ["Long sturdy bird beak for pinching", "Kitchen tongs for grabbing"],
        ["Thick furry polar bear coat", "Insulated winter parka"],
      ],
    },
    check: {
      prompt:
        "A student wants to design a glove that helps people climb wet glass without slipping, copying a tree frog's sticky toe pads. Which feature should the student include on the glove?",
      choices: [
        "Smooth slippery wax coating across the fingers",
        "Long stiff wooden sticks taped to the wrist",
        "Soft grippy textured pads along the fingertips",
      ],
      correct: 2,
    },
    reteach:
      "When you want to invent a tool by copying nature, follow two easy steps. First, ask what job a plant or animal part does: sharp rose thorns keep hungry animals away from the stem, and wide maple wings catch the breeze so seeds glide gently down. Second, ask what human problem needs that same job: a soft parachute copies gliding seeds to slow a falling package, and a spiky bird guard copies thorns to keep pigeons off a sign.",
    transfer: {
      setting: "school garden shed",
      prompt:
        "Our garden lettuce keeps getting nibbled by rabbits, and we want a gentle way to protect the garden border by copying a cactus plant's outer part. Which design copies the cactus to solve the problem?",
      choices: [
        "A bumpy, bristly brush border around the bed that rabbits prefer not to step over",
        "A smooth flat welcome mat laid across the dirt path",
        "A bright painted flag waving high on the shed roof",
      ],
      correct: 0,
    },
    show: {
      prompt:
        "A hiker needs a water bottle holder that stays clipped shut while walking on bumpy trails, inspired by how a mussel clings tightly or how burrs grip cloth. Which explanation shows a true nature-inspired design?",
      choices: [
        "Paint green leaves on a plain paper bag so it looks pretty outdoors",
        "Use hook-and-loop straps copied from hooked plant burrs so the flap grips closed tightly",
        "Carry an open cup in both hands because nature does not have closures",
      ],
      correct: 1,
      rubric: {
        what: "Match a plant or animal outer part to its survival job and design a human solution that copies it",
        notYet: "Names an animal or tool without yet connecting how the living part's job solves a human problem.",
        partly: "Matches a living part to its job, needing one prompt to connect it to a matching human design.",
        yes: "Accurately links a plant or animal outer part to its survival function and selects or explains a matching human design.",
      },
    },
  },

  "ngss.1-ls1-2": {
    materials: "animal family photo cards, read-aloud fact cards, and behavior matching strips",
    teach:
      "When we read nature books and watch wildlife videos, we see repeating patterns in how animal parents and babies act together to help the young survive. Baby birds open their beaks wide and chirp loudly, and their parents fly back with worms to feed them. Baby kittens mew when they are cold, and the mother cat curls around them to keep them warm and safe. Across many animal families, young signal a need and parents respond with food, warmth, or protection.",
    guided: {
      prompt:
        "In a nature video, baby robins stretch their necks and chirp loudly inside the nest, and the parent robin drops a caterpillar into a beak. How does this behavior help the young survive?",
      choices: [
        "It helps the nest blow off the branch",
        "It makes sure the hungry chicks get food to grow",
        "It teaches the caterpillar how to fly",
      ],
      correct: 1,
      hint: "Think about what the chirping chicks need and what the parent brings them.",
    },
    practice: {
      prompt:
        "A nature book shows a mother duck quacking softly as her ducklings paddle in a neat line right behind her, and a mother deer nudging her fawn into tall grass when a fox walks by. What shared pattern appears in both animal families?",
      choices: [
        "Both baby animals build their own houses before sunset",
        "Both parents leave their young alone in open fields",
        "Both parents guide and protect their young from danger",
      ],
      correct: 2,
    },
    sort: {
      prompt:
        "Match each parent-and-baby animal behavior from our read-aloud cards to how it helps the young survive.",
      pairs: [
        ["Penguin parent tucks chick on top of its warm feet", "Keeps the baby warm"],
        ["Mother robin drops berries into chirping beaks", "Feeds hungry young"],
        ["Adult elephants form a tight circle around a calf", "Protects from predators"],
        ["Mother otter carries her pup on her belly in water", "Keeps baby safe while moving"],
      ],
    },
    check: {
      prompt:
        "Puppies whine when they get separated, baby chicks peep when chilled, and human babies cry when hungry. What common pattern do these young animals show?",
      choices: [
        "Young animals make signals that let their parents know they need care",
        "Young animals make sounds only after they are fully grown",
        "Young animals make noise to chase their parents away",
      ],
      correct: 0,
    },
    reteach:
      "Look at two animal family cards side by side: a mother kangaroo carrying a joey in her pouch and a mother fox bringing food to cubs in a den. Even though kangaroos and foxes look very different, their behaviors follow the same survival story! First, the baby lets the parent know it needs help or stays close. Next, the parent answers by feeding, warming, carrying, or guarding the baby until it grows strong enough to live on its own.",
    transfer: {
      setting: "zoo observation board",
      prompt:
        "At the zoo, Malik reads a sign about meerkats: adult meerkats stand tall to watch for hawks and bark an alarm call so the pups dash down into the burrow. Which pattern from our class books matches what Malik read?",
      choices: [
        "Young animals hunt hawks while adults nap underground",
        "Parents watch for danger and signal so their young can reach safety",
        "Meerkat pups live apart from adults from the day they are born",
      ],
      correct: 1,
    },
    show: {
      prompt:
        "After reading about bears, penguins, and songbirds, your teacher asks for one behavior pattern shared across different animal families. Which answer best uses evidence from these sources?",
      choices: [
        "Every animal family builds nests out of mud in tall oak trees",
        "Only birds take care of their babies while furred animals never do",
        "Across many animal families, babies signal needs and parents feed, warm, or guard them",
      ],
      correct: 2,
      rubric: {
        what: "Identify a survival behavior pattern shared across animal parents and their young using informational sources",
        notYet: "Names an animal from a picture without yet telling how parent or baby behaviors help survival.",
        partly: "Explains how one animal parent helps its young, needing a prompt to connect that pattern across another animal family.",
        yes: "Matches parent and young behaviors to survival needs and states a clear pattern seen across different animal families.",
      },
    },
  },

  "ngss.1-ls3-1": {
    materials: "parent-and-offspring photo sets of dogs, frogs, sunflowers, and maple seedlings",
    teach:
      "Look closely at a mother dog and her puppy, or a tall sunflower and a tiny sunflower sprout. Right away you can tell they belong to the same kind of living thing—both dogs have floppy ears, fur, and four paws, and both sunflowers have fuzzy green stems and broad leaves. Yet they are not exact twin copies! The puppy may be much smaller with fewer spots or lighter fur, and the young sprout has fewer leaves than the grown plant.",
    guided: {
      prompt:
        "A mother spotted goat has white fur, two ears, four hooves, and seven brown patches. Her kid has white fur, two ears, four hooves, and three brown patches. How does the kid compare to its parent?",
      choices: [
        "It looks completely like a different animal species",
        "It is an identical twin with the exact same size and patches",
        "It looks much like its parent, with small differences in size and patch pattern",
      ],
      correct: 2,
      hint: "Notice both the traits they share and the traits that differ.",
    },
    practice: {
      prompt:
        "Elena planted seeds from a tall tomato plant with jagged green leaves. Two weeks later, tiny seedlings grew with the same jagged leaf shape, only much smaller and with no red tomatoes yet. What does Elena's observation show?",
      choices: [
        "Young plants resemble their parent plant without being exact copies",
        "Seeds from a tomato plant grow into pine trees with needles",
        "Young seedlings pop out of soil already holding full-size red fruit",
      ],
      correct: 0,
    },
    sort: {
      prompt:
        "Compare a young spotted black-and-white calf and its parent cow. Sort each observation into Way they are alike or Way they are different.",
      pairs: [
        ["Both have four legs with hooves", "Way they are alike"],
        ["Both have soft fur and long tails", "Way they are alike"],
        ["The calf is much shorter and lighter", "Way they are different"],
        ["The calf has a different shape of black spots", "Way they are different"],
      ],
    },
    check: {
      prompt:
        "Our class matches photos of oak acorns sprouting into baby oak trees beside tall parent oak trees. Which pair of observations accurately describes both likeness and difference?",
      choices: [
        "Alike: same giant height; Different: baby oak has feather wings",
        "Alike: same wavy lobed leaf shape; Different: baby oak has a thin stem and only four leaves",
        "Alike: neither has roots; Different: parent oak grows underwater",
      ],
      correct: 1,
    },
    reteach:
      "Play a quick 'Same and Different' game with two photos: a mother cat and her kitten. Put one finger on a 'Same' feature—both have pointed ears, whiskers, and furry tails, which shows the kitten comes from the cat family. Now put another finger on a 'Different' feature—the kitten is tiny, its stripes are paler, and it has a white chin patch the mother lacks. Young plants and animals always share big family traits while keeping their own little differences.",
    transfer: {
      setting: "neighborhood park pond",
      prompt:
        "At the pond, Owen spots a mother mallard duck leading five fluffy yellow-and-brown ducklings. They all have flat bills and webbed feet, though the ducklings are tiny and lack shiny adult feathers. What conclusion fits Owen's observation?",
      choices: [
        "The ducklings must belong to a snapping turtle because they are fuzzy",
        "Every duckling is already an exact copy of the adult duck",
        "The ducklings share key body parts with their parent while differing in size and feathers",
      ],
      correct: 2,
    },
    show: {
      prompt:
        "You examine a tray of marigold seedlings grown from one parent marigold flower. Every seedling has the parent's feathery green leaves, yet one is slightly taller and two have curled first leaves. What do these observations show?",
      choices: [
        "Young plants look much like their parents in leaf shape, but each young plant has small differences",
        "Young plants never share any parts with the plant whose seeds they came from",
        "All seedlings from one parent must always be the exact same height and shape",
      ],
      correct: 0,
      rubric: {
        what: "Explain using observations that young plants and animals resemble their parents without being exact copies",
        notYet: "Matches pictures without yet pointing to either a shared trait or a difference between parent and young.",
        partly: "Names either how the young looks like the parent or how it differs, needing a prompt to include both.",
        yes: "Uses concrete observations to describe at least one trait shared with the parent and one way the young differs.",
      },
    },
  },

  "ngss.1-ps4-1": {
    materials: "rubber bands stretched over cups, small hand drums, uncooked rice grains, and tuning forks",
    teach:
      "Have you ever rested two gentle fingers on your throat while humming? That tiny tickle is a vibration—a quick back-and-forth shake! Whenever an object makes a sound, something is vibrating: a plucked rubber band shakes back and forth, a tapped drumhead bounces up and down, and a struck tuning fork buzzes. Even cooler, sound travels and can make other things vibrate too, like making rice grains dance on top of a drum—and when you stop the shaking with your hand, the sound stops right away.",
    guided: {
      prompt:
        "Zoe stretches a rubber band across an open cup and plucks it. She hears a low twang and sees the rubber band look fuzzy as it shakes. What makes the twang sound?",
      choices: [
        "The rubber band vibrating back and forth",
        "The color of the plastic cup sitting on the table",
        "The shadow of Zoe's elbow on the floor",
      ],
      correct: 0,
      hint: "Look closely at what the rubber band is doing while you hear the sound.",
    },
    practice: {
      prompt:
        "Kaleb taps a metal tuning fork so it hums, then gently pinches the two prongs tight with his fingers. The shaking stops immediately. What happens to the humming sound?",
      choices: [
        "The humming gets twice as loud",
        "The humming turns into a drumbeat",
        "The humming stops as soon as the vibration stops",
      ],
      correct: 2,
    },
    sort: {
      prompt:
        "Our class tested four sound-makers at the science table. Match each sound to the part that vibrates to make it.",
      pairs: [
        ["Plucked guitar string", "Shaking stretched wire"],
        ["Tapped classroom drum", "Bouncing tight drumhead"],
        ["Ringing metal triangle", "Buzzing metal rod"],
        ["Humming a quiet song", "Vibrating vocal cords in your throat"],
      ],
    },
    check: {
      prompt:
        "We sprinkle uncooked rice grains on tight plastic wrap stretched over a bowl. When a partner bangs a metal pot right beside the bowl without touching it, the rice jumps up and down! What does this test show?",
      choices: [
        "Rice grains jump on their own whenever they feel warm",
        "Sound traveling through the air can make other materials vibrate",
        "Plastic wrap moves only when someone pokes it with a spoon",
      ],
      correct: 1,
    },
    reteach:
      "Let us feel sound and movement together with a paper strip held in front of a small classroom speaker. When the music is paused, the paper hangs completely still. When we turn the music on, sound vibrations push through the air and make the hanging paper flutter! Now pluck a ruler pressed firmly over a desk edge: while it shakes, you hear a boing; the second you press it flat and stop the shaking, silence returns. Vibration and sound always travel together.",
    transfer: {
      setting: "music room xylophone",
      prompt:
        "In music class, Hannah strikes a metal xylophone bar and hears a bright ring. She wants the note to stop cleanly before the next line of the song. What should Hannah do?",
      choices: [
        "Rest her hand gently on the metal bar to stop it from vibrating",
        "Wave the wooden mallet in the air above the bar",
        "Step backward three paces while the bar keeps shaking",
      ],
      correct: 0,
    },
    show: {
      prompt:
        "You plan a two-part classroom test: first you pluck a stretched band and watch it buzz, then you hold a ringing bell near thin tissue paper and watch the paper tremble. Which science idea do both tests support?",
      choices: [
        "Only heavy metal objects can ever make a sound",
        "Quiet sounds never involve any moving parts",
        "Vibrating materials make sound, and sound can make other materials vibrate",
      ],
      correct: 2,
      rubric: {
        what: "Demonstrate and explain that vibrating materials produce sound and sound can set materials vibrating",
        notYet: "Names a noisy object without yet linking the sound to shaking or vibration.",
        partly: "Shows that a shaking object makes sound, needing a cue to connect stopping vibration or sound making another object move.",
        yes: "Uses hands-on evidence to show both that vibrations create sound and that sound causes nearby materials to vibrate.",
      },
    },
  },

  "ngss.1-ps4-2": {
    materials: "shoebox dark boxes with peek holes and top flaps, small toy figures, and mini flashlights",
    teach:
      "Have you ever walked into a totally dark closet and tried to spot your shoes? Even with your eyes wide open, you cannot see an object unless light is shining on it—or unless the object gives off its own light, like a glowing flashlight bulb or a firefly. In our shoebox lab, a toy dinosaur sits inside a closed box. When the light flap stays shut, everything looks pitch black; the moment we open the flap or click on a flashlight, light reaches the toy and lets us see it clearly!",
    guided: {
      prompt:
        "A red toy car sits inside a sealed shoebox with a tiny peek hole and a closed top flap. When Ben peeks through the hole with the flap closed tight, what will he see?",
      choices: [
        "Bright red stripes glowing clearly on the car",
        "Complete darkness, because no light is shining on the toy car",
        "A blurry blue car even with zero light inside",
      ],
      correct: 1,
      hint: "Remember whether a plain toy car makes its own light or needs light shining on it.",
    },
    practice: {
      prompt:
        "Next, Ben opens the top flap of the shoebox so classroom lamp light streams onto the red toy car. Now he can see every wheel and window! What changed so Ben could see the car?",
      choices: [
        "Light entered the box and shone on the toy car",
        "The plastic toy car started making its own electricity",
        "Ben's eyes began shooting laser beams into the cardboard",
      ],
      correct: 0,
    },
    sort: {
      prompt:
        "Sort each item in a pitch-dark room into Seen because it makes its own light or Needs another light shining on it to be seen.",
      pairs: [
        ["Switched-on flashlight bulb", "Makes its own light"],
        ["Glowing firefly in summer grass", "Makes its own light"],
        ["Wooden building block on a shelf", "Needs light shining on it"],
        ["Red apple sitting in a bowl", "Needs light shining on it"],
      ],
    },
    check: {
      prompt:
        "Two friends put a yellow rubber duck and a switched-on glow stick inside a dark box with the lid closed. When they peek through the pinhole, what will they observe?",
      choices: [
        "They see the rubber duck clearly and cannot see the glow stick",
        "They cannot see either object at all",
        "They see the lit glow stick and the parts of the duck touched by its light",
      ],
      correct: 2,
    },
    reteach:
      "Try cupping both hands tightly around a small shiny marble on your desk with zero cracks for light to sneak through. No matter how shiny the marble looked a moment ago, inside pitch-black darkness it disappears from view because plain objects do not make their own light. Lift one edge of your hand so room light pours in, and—pop!—the marble appears right away. Seeing any non-glowing object always requires a source of light shining on it.",
    transfer: {
      setting: "evening bedroom closet",
      prompt:
        "Before bed, Sofia's room is dark and she wants to find her green storybook on the bookshelf without bumping into toys. Based on our dark-box investigation, what will let Sofia see the book?",
      choices: [
        "Staring extra hard at the dark shelf with all lights off",
        "Turning on her bedside lamp or flashlight so light shines on the shelf",
        "Listening closely to hear which book is green",
      ],
      correct: 1,
    },
    show: {
      prompt:
        "After peeking into the dark shoebox first with the lid closed and then with a flashlight turned on, which evidence-based conclusion should you record in your science journal?",
      choices: [
        "We can only see objects when light shines on them or when they give off their own light",
        "Brightly colored objects stay easy to see even in total darkness",
        "Waiting five minutes lets our eyes see plain toys with zero light",
      ],
      correct: 0,
      rubric: {
        what: "Use dark-box observations to explain that objects can be seen only when illuminated by light",
        notYet: "States that bright colors can be seen in total darkness without referring to light.",
        partly: "Reports what happened inside the dark box, needing one cue to state the general rule that light is needed to see.",
        yes: "Uses dark-box observations to explain clearly that we can only see objects when light shines on them or they emit light.",
      },
    },
  },

  "ngss.1-ps4-3": {
    materials: "flashlights, clear plastic wrap, wax paper, cardboard squares, and hand mirrors",
    teach:
      "When you aim a flashlight beam at different classroom materials, the light behaves in four exciting ways! Clear glass or plastic wrap lets almost all the light pass straight through, lighting up the wall brightly. Wax paper or frosted plastic lets only some light sneak through, creating a soft blurry glow. Solid cardboard or wood blocks the light completely and makes a dark shadow behind it. And a smooth mirror bounces the light beam off in a brand-new direction!",
    guided: {
      prompt:
        "Marcus aims a flashlight straight at a thick piece of brown cardboard held in front of a white wall. What will he see on the wall behind the cardboard?",
      choices: [
        "A bright crisp beam passing straight through the cardboard",
        "A beam bouncing backward onto the ceiling only",
        "A dark shadow where the cardboard blocked the light",
      ],
      correct: 2,
      hint: "Cardboard is solid and does not let light pass through it.",
    },
    practice: {
      prompt:
        "Sora wants a window for her playhouse that lets bright sunlight pass straight through so she can see the garden clearly outside. Which tested material should Sora pick?",
      choices: [
        "Thick black felt fabric",
        "Clear plastic sheet",
        "Shiny aluminum pan lid",
      ],
      correct: 1,
    },
    sort: {
      prompt:
        "Our class shined a flashlight at four different materials. Match each material to what happened to the light beam.",
      pairs: [
        ["Clear glass jar lid", "Light passes straight through"],
        ["Sheet of white wax paper", "Some light passes through, blurry"],
        ["Wooden building block", "Blocks light and makes a shadow"],
        ["Smooth classroom hand mirror", "Bounces the beam a new way"],
      ],
    },
    check: {
      prompt:
        "You tilt a shiny mirror inside a flashlight beam and notice a bright circle of light appear over on the side wall. What did the mirror do to the light beam?",
      choices: [
        "Redirected the light beam by bouncing it toward the side wall",
        "Soaked up the entire beam so no light left the mirror",
        "Turned the light beam into cold wind",
      ],
      correct: 0,
    },
    reteach:
      "Hold one flashlight steady and slide four cards across the beam like a puppet show! Card one—clear plastic—lets the bright circle stay strong on the wall. Card two—wax paper—turns the bright circle into a soft, cloudy glow because only part of the light gets through. Card three—thick cardboard—cuts off the beam and draws a crisp shadow. Card four—a small mirror—sends that bright circle zooming sideways onto a different wall. Each material changes the beam's path in its own repeatable way.",
    transfer: {
      setting: "sunny classroom window",
      prompt:
        "During afternoon reading time, bright glare hits the picture rug, so the class wants a shade that still lets soft gentle light in without a harsh blinding beam. Which material fits that job best?",
      choices: [
        "A sheet of completely clear plastic wrap",
        "A solid metal cookie tray taped over the glass",
        "Frosted translucent paper that lets soft blurry light through",
      ],
      correct: 2,
    },
    show: {
      prompt:
        "Before testing, a partner holds a piece of frosted milk-jug plastic and a wooden ruler near a flashlight. Which prediction accurately compares what the light beam will do with each material?",
      choices: [
        "Both the frosted plastic and wooden ruler will let the whole crisp beam shine straight through",
        "The frosted plastic will let soft blurry light pass through, while the wooden ruler will block light and cast a shadow",
        "The wooden ruler will bounce a mirror spotlight while the frosted plastic makes pitch blackness",
      ],
      correct: 1,
      rubric: {
        what: "Sort materials and predict how a light beam behaves with clear, translucent, opaque, and reflective objects",
        notYet: "Guesses outcomes for materials without distinguishing between light passing through, blocking, or bouncing.",
        partly: "Sorts or predicts two material types accurately, needing a prompt to explain translucent or reflective effects.",
        yes: "Accurately predicts and explains how clear, blurry, light-blocking, and mirror-like materials affect a light beam.",
      },
    },
  },

  "ngss.1-ps4-4": {
    materials: "flashlights with colored cellophane, paper cups with cotton string, and desk bells",
    teach:
      "People have sent messages across rooms, streets, and oceans using light and sound for hundreds of years! A lighthouse flashes bright light to warn ships, a school bell rings to tell everyone recess is over, and two paper cups tied to a tight string carry voice vibrations to a friend across the room. For any light or sound device to communicate clearly, both the sender and the receiver must agree ahead of time on what each signal means.",
    guided: {
      prompt:
        "Jaden and Kayla agree on a flashlight code from across the dark hallway: one blink means 'Come in' and two blinks mean 'Wait outside.' Jaden flashes the light two times. What message did Kayla receive?",
      choices: [
        "Wait outside",
        "Come in right now",
        "Turn off all lights",
      ],
      correct: 0,
      hint: "Check the code they agreed on for two blinks.",
    },
    practice: {
      prompt:
        "Amir and Rosa build a string telephone with two paper cups and long cotton string. When the string hangs loose and saggy on the floor, Rosa cannot hear Amir whisper. What change will help the sound message travel?",
      choices: [
        "Cut the string in half so each cup stays separate",
        "Step apart slightly so the string pulls tight and carries vibrations",
        "Stuff thick wool socks inside both paper cups",
      ],
      correct: 1,
    },
    sort: {
      prompt:
        "Look at four classroom or community communication devices. Sort each one into Sends a message with light or Sends a message with sound.",
      pairs: [
        ["Red and green crosswalk signals", "Uses light"],
        ["Flashlight blinks across a gym", "Uses light"],
        ["School bell ringing at dismissal", "Uses sound"],
        ["Drumbeat pattern from the teacher", "Uses sound"],
      ],
    },
    check: {
      prompt:
        "Eli taps a desk bell three times from the far corner of the room, but his partner looks confused and shrugs. What important design step did Eli forget?",
      choices: [
        "Painting the metal bell bright purple first",
        "Moving into a different building down the block",
        "Agreeing with his partner on what three bell rings mean",
      ],
      correct: 2,
    },
    reteach:
      "Designing a message device takes two simple parts: a signal that travels across the space, and a shared code chart. Suppose your partner sits across the noisy lunchroom where talking is hard to hear—a bright flashlight with green cellophane for 'Yes' and red cellophane for 'Stop' travels straight across the room! Or if your partner is around a corner where they cannot see a light, a clear drum or bell pattern carries around the bend. Test it once together so you know your partner receives the exact message.",
    transfer: {
      setting: "sunny backyard playhouse",
      prompt:
        "Maya wants to tell her brother in the upstairs window that snacks are ready, even though the window is closed so he cannot hear her voice clearly. Which device solves Maya's communication problem?",
      choices: [
        "Tapping a tiny pencil lightly against soft grass",
        "Whispering into a closed cardboard shoebox",
        "Waving a bright flashlight covered with agreed blue plastic for 'Snack time'",
      ],
      correct: 2,
    },
    show: {
      prompt:
        "Your partner sits across a wide classroom behind a tall book stack that blocks their view of your desk, so they cannot see a light. Which design will successfully send them a two-part message ('Ready' or 'Need help')?",
      choices: [
        "Shine a dim penlight under your desk chair",
        "Use a desk bell with an agreed code: one ring means 'Ready' and two rings mean 'Need help'",
        "Write tiny pencil letters on a sticky note and keep it on your desk",
      ],
      correct: 1,
      rubric: {
        what: "Design and test a light or sound communication device with clear agreed signal meanings",
        notYet: "Makes a light or sound without yet setting a clear message meaning or matching the setting.",
        partly: "Chooses a working light or sound signal, needing a prompt to state the agreed code for the receiver.",
        yes: "Selects or builds an appropriate light or sound device for the distance and explains the agreed meaning of each signal.",
      },
    },
  },

  // =========================================================================
  // GRADE 2 SCIENCE (15 skills)
  // =========================================================================

  "aivo.science.2.claim-with-one-support": {
    materials: "investigation data charts, two toy ramps, sticky notes, and magnifying glasses",
    teach:
      "In science, a claim is your clear answer to what happened in an investigation—and a strong claim never stands alone! Right beside your claim, you point to one recorded observation, measurement, or count from your test that backs it up. For example, if our chart shows the toy car rolled 42 centimeters on the smooth tile and 18 centimeters on the fuzzy rug, our claim is that the car rolled farther on smooth tile, backed up by 42 centimeters versus 18 centimeters.",
    guided: {
      prompt:
        "Our class tested three paper airplanes and wrote the distances on a board: Fold A flew 3 meters, Fold B flew 6 meters, and Fold C flew 4 meters. Which claim and support pair matches the class chart?",
      choices: [
        "Claim: Fold C flew farthest; Support: I like the blue paper on Fold C",
        "Claim: Fold B flew farthest; Support: our chart recorded 6 meters for Fold B, more than 3 or 4 meters",
        "Claim: Fold A flew farthest; Support: Fold A had the pointiest nose before we threw it",
      ],
      correct: 1,
      hint: "Look for the claim backed up by an actual recorded distance from the board.",
    },
    practice: {
      prompt:
        "Owen makes the claim: 'The wide sponge soaked up more water than the cloth rag.' Which recorded note from the lab actually supports Owen's claim?",
      choices: [
        "The cloth rag was bright orange and folded neatly",
        "We tested both items on Tuesday right after math",
        "The sponge held 14 spoonfuls of water while the cloth rag held 6 spoonfuls",
      ],
      correct: 2,
    },
    sort: {
      prompt:
        "Read four student notes from a magnet test with paper clips. Sort each note into Strong test evidence or Opinion or unrelated detail.",
      pairs: [
        ["The horseshoe magnet lifted 11 paper clips", "Strong test evidence"],
        ["The small button magnet lifted 3 paper clips", "Strong test evidence"],
        ["The red horseshoe magnet looks cooler", "Opinion or unrelated detail"],
        ["My cousin owns a giant magnet at home", "Opinion or unrelated detail"],
      ],
    },
    check: {
      prompt:
        "Class data from a melting test shows an ice cube in a sunny window melted in 12 minutes, while a matched cube in a shady corner melted in 31 minutes. Which statement gives a claim backed by recorded evidence?",
      choices: [
        "The shady ice melted sooner because the corner was quiet",
        "Sunlight made the ice melt sooner; our chart shows 12 minutes in sun compared with 31 minutes in shade",
        "Both ice cubes melted at the exact same time because they came from the same tray",
      ],
      correct: 1,
    },
    reteach:
      "Think of a claim and its support like a tabletop and a sturdy leg holding it up. The tabletop is your claim: 'The tall ramp sent the marble farther.' The leg underneath is your recorded observation: 'We measured 55 centimeters from the tall ramp and only 25 centimeters from the low ramp.' Before you share any claim, tap your data chart with one finger and ask, 'Which number or observation on this page proves my sentence is true?'",
    transfer: {
      setting: "school garden rain gauge",
      prompt:
        "The gardening club checks two rain gauges after a storm. The open-sky gauge collected 4 centimeters of rain, while the gauge beneath the thick oak tree collected 1 centimeter. Which claim and support pair fits these readings?",
      choices: [
        "The oak tree blocked part of the rain, supported by 1 centimeter under the tree versus 4 centimeters in the open",
        "No rain fell anywhere on the schoolyard, supported by the wet sidewalk",
        "The tree made extra rain fall, supported by the big green leaves",
      ],
      correct: 0,
    },
    show: {
      prompt:
        "Your partner tested two shoe soles on a tilted board: the grooved rubber sole stayed still at a steep tilt, while the smooth plastic sole slid down right away. Which statement states a clear claim and backs it up with test evidence?",
      choices: [
        "Smooth plastic grips best because it looks shiny and clean",
        "Both soles slipped equally because boards are always slippery",
        "The grooved rubber sole gripped better, backed by the test showing it stayed put while smooth plastic slid",
      ],
      correct: 2,
      rubric: {
        what: "State a scientific claim about a test outcome and cite a recorded observation or count that supports it",
        notYet: "Offers a guess or personal preference without pointing to any recorded test observation.",
        partly: "States an accurate claim about the test result, needing a cue to point to the specific recorded data.",
        yes: "States an accurate claim and clearly cites the recorded observation, measurement, or count that supports it.",
      },
    },
  },

  "aivo.science.2.compare-model-to-real": {
    materials: "classroom globes, clay mountain models, toy skeletons, and match-vs-differ T-charts",
    teach:
      "Every science model helps us understand a real object or place, yet no model is completely identical to the real thing! When we compare a plastic globe to the real Earth, one match is that both are round spheres showing continents and oceans in the same places. One big difference is that the globe is small enough to spin on a desk and has smooth printed mountains instead of real rocky peaks. Naming both matches and differences helps us spot ways to improve a model.",
    guided: {
      prompt:
        "Our class examines a small plastic model of a human tooth beside a poster of real teeth inside a mouth. What is one way the model matches a real tooth and one way it differs?",
      choices: [
        "Match: both can chew real apples; Difference: only the model is white",
        "Match: both are made of hard plastic; Difference: real teeth are much bigger than the desk model",
        "Match: both have the same bumpy crown and roots shape; Difference: the model is giant plastic instead of living bone-like enamel",
      ],
      correct: 2,
      hint: "Look for a real shape feature they share and a size or material difference.",
    },
    practice: {
      prompt:
        "Maya built a shoebox model of a pond using blue paper for water, pebbles for the shore, and clay frogs. How does Maya's model differ from a real pond?",
      choices: [
        "The blue paper water cannot ripple, flow, or let real frogs swim inside it",
        "A real pond never has rocks or pebbles around its shoreline",
        "The shoebox pond is much larger and deeper than a real outdoor pond",
      ],
      correct: 0,
    },
    sort: {
      prompt:
        "Compare a folded paper airplane model with a real passenger jet. Sort each statement into Way the model matches or Way the model differs.",
      pairs: [
        ["Both have two wings that glide through air", "Way the model matches"],
        ["Both have a pointed front nose", "Way the model matches"],
        ["The paper plane has no engines or seats", "Way the model differs"],
        ["The paper plane fits easily in one hand", "Way the model differs"],
      ],
    },
    check: {
      prompt:
        "Jules made a clay model of a volcano shaped like a cone, but the whole outside is flat and closed at the top with no opening. Which change would make Jules's model match a real volcano better?",
      choices: [
        "Paint purple polka dots along the base of the cone",
        "Press a crater opening into the top where lava and ash can exit",
        "Flatten the clay cone into a flat pancake on the tray",
      ],
      correct: 1,
    },
    reteach:
      "Grab a toy car and picture a real family car parked outside. Make two quick columns: 'Like the real car' and 'Not like the real car.' Both have four round wheels that roll and a boxy body with windows—great matches! Yet the toy car has no engine, no steering wheel that turns real tires, and fits right in your pocket—clear differences! Whenever you judge a science model, celebrate what it shows well and note one detail it leaves out.",
    transfer: {
      setting: "school aquarium corner",
      prompt:
        "Sam draws a flat paper diagram of our classroom fish tank showing gravel at the bottom, green plants, and three fish. His partner notices the diagram leaves out the bubbling air filter that keeps the fish healthy. What is the strongest way to evaluate and improve Sam's model?",
      choices: [
        "Erase the gravel and fish because paper diagrams can never show real tanks",
        "Claim the drawing is an exact match because it uses green crayon for plants",
        "Note that the gravel and plants match the tank, and add the air filter so the model shows an important missing part",
      ],
      correct: 2,
    },
    show: {
      prompt:
        "You compare a classroom foam-ball model of the Sun and Earth with the real Sun and Earth in space. Which evaluation accurately identifies one match, one difference, and one useful improvement?",
      choices: [
        "Match: both are round spheres; Difference: the foam Sun is way too close in size to Earth; Improvement: use a much larger ball for the Sun",
        "Match: the foam Sun burns hot gas; Difference: real Earth is flat; Improvement: squash the Earth ball flat",
        "Match: both sit on wooden sticks in space; Difference: real Earth has no oceans; Improvement: paint Earth solid gray",
      ],
      correct: 0,
      rubric: {
        what: "Compare a model to the real object by naming one match, one difference, and a way to improve it",
        notYet: "Describes only the model or calls it identical to the real thing without naming a difference.",
        partly: "Names either a match or a difference between the model and the real thing, needing a cue for the other or an improvement.",
        yes: "Clearly identifies one way the model matches the real thing, one way it differs, and a sensible improvement.",
      },
    },
  },

  "aivo.science.2.keep-science-notebook": {
    materials: "lined-and-blank science notebooks, colored pencils, date stamps, and hand lenses",
    teach:
      "Real scientists carry field notebooks everywhere so they—and their teammates—can remember exactly what happened long after an experiment ends! A helpful Grade 2 science notebook entry includes the date or day, a clear drawing of what you really observed, simple labels pointing to parts, and any measurements or counts you took. When your entry is clear and truthful, a partner can open your notebook next week and know what you saw without guessing.",
    guided: {
      prompt:
        "Tessa wants her partner to understand her plant-growth notebook page tomorrow. Which combination of details makes her science notebook entry easiest for a partner to read?",
      choices: [
        "A dated drawing of the sprout with labels for stem and leaves plus the height count",
        "A smiley face and the single word 'Cool' written in the corner",
        "A drawing of a purple dragon flying over a castle",
      ],
      correct: 0,
      hint: "Think about what clues your partner needs to see what actually happened in the test.",
    },
    practice: {
      prompt:
        "Devon opens his partner's notebook from a magnet test and sees a neat picture of a magnet touching four paper clips, labeled '4 clips stuck' and 'wooden block: 0 clips.' What can Devon tell from this entry?",
      choices: [
        "The wooden block lifted four heavy magnets off the table",
        "The magnet picked up four paper clips and did not attract the wooden block",
        "No items were tested because the page shows no drawings",
      ],
      correct: 1,
    },
    sort: {
      prompt:
        "Sort four notebook items into Helps a partner understand the test or Leaves a partner guessing.",
      pairs: [
        ["Arrows pointing to labeled plant roots and leaves", "Helps a partner understand"],
        ["Day 1 and Day 5 dates written above two drawings", "Helps a partner understand"],
        ["One scribbled loop with zero words or numbers", "Leaves a partner guessing"],
        ["Writing 'It did stuff' without saying what moved", "Leaves a partner guessing"],
      ],
    },
    check: {
      prompt:
        "During a snail observation, Mei draws a brown spiral shell, two eye stalks, and a shiny slime trail, then forgets to add labels or words. What quick addition will make her notebook entry much clearer for a classmate?",
      choices: [
        "Color over the whole drawing with thick black crayon",
        "Tear the page out so she can start a story about rockets",
        "Add short labels like 'shell,' 'eye stalks,' and 'slime trail' with arrows",
      ],
      correct: 2,
    },
    reteach:
      "Before you close your science notebook, run the 'Partner Peek Test.' Imagine handing your open page to a friend who missed today's lab. Could they answer three quick questions just from your page? First, what did you observe? Second, what parts or changes showed up in your picture and labels? Third, what number or count did you record? Adding a date, truthful sketch, neat arrows, and real numbers turns any page into a true scientist's record.",
    transfer: {
      setting: "classroom weather station",
      prompt:
        "It is your turn to record Tuesday's afternoon weather in the class weather binder so Friday's team can compare days. Which entry gives Friday's team the clearest information?",
      choices: [
        "Tuesday, Oct 14: drew gray clouds, raindrops, and wrote 'cool wind, 2 cm rain in cup'",
        "Wrote 'Weather was fine' with no date, picture, or measurements",
        "Drew bright sunshine because you wished it would stop raining",
      ],
      correct: 0,
    },
    show: {
      prompt:
        "You observed a sugar cube dissolve in warm water for two minutes. Which notebook entry accurately records your observation so a partner can understand what happened?",
      choices: [
        "A blank box titled 'Water' with the word 'Magic!' underneath",
        "Two dated sketches—'Start: white square cube at bottom' and 'After 2 min: clear water, cube gone'—with labeled cups",
        "One picture of a bakery cake because sugar goes into cake",
      ],
      correct: 1,
      rubric: {
        what: "Record clear, labeled picture-and-word science notebook observations a partner can interpret",
        notYet: "Draws an unlabeled sketch or writes a vague opinion that does not convey what was observed.",
        partly: "Includes a relevant sketch or phrase, needing a cue to add clear labels, dates, or counts for a partner.",
        yes: "Produces a clear, truthful notebook entry with labeled drawings and words or numbers a partner easily understands.",
      },
    },
  },

  "aivo.science.2.measure-in-centimeters": {
    materials: "centimeter rulers, classroom leaves, twigs, pinecones, and measurement data tables",
    teach:
      "When scientists around the world want to compare exact lengths, they measure in centimeters using a ruler! Always line up one end of your object right at the 0 mark—not the plastic edge of the ruler if zero starts slightly inward. Look where the other end lands on the centimeter scale, write that number with 'cm' in your data table, and then compare the numbers across objects to find the longest and shortest.",
    guided: {
      prompt:
        "Carlos lines up one end of a maple leaf at the 0 cm mark on his ruler, and the tip reaches the 9 mark. What measurement should he write in his table?",
      choices: [
        "10 cm because he should start at 1",
        "9 cm",
        "5 cm by cutting the number in half",
      ],
      correct: 1,
      hint: "When the leaf begins right at 0 cm, read the centimeter number at the leaf's tip.",
    },
    practice: {
      prompt:
        "Look at Lila's leaf table: Oak leaf = 14 cm, Birch leaf = 7 cm, Elm leaf = 11 cm. Which leaf is the shortest, and which is the longest?",
      choices: [
        "Shortest: Birch leaf (7 cm); Longest: Oak leaf (14 cm)",
        "Shortest: Elm leaf (11 cm); Longest: Birch leaf (7 cm)",
        "Shortest: Oak leaf (14 cm); Longest: Elm leaf (11 cm)",
      ],
      correct: 0,
    },
    sort: {
      prompt:
        "Four twigs were measured in centimeters from the 0 mark and recorded in a table. Match each twig measurement to its order from shortest to longest.",
      pairs: [
        ["Twig A: 5 cm", "Shortest twig"],
        ["Twig B: 9 cm", "Second shortest twig"],
        ["Twig C: 13 cm", "Second longest twig"],
        ["Twig D: 18 cm", "Longest twig"],
      ],
    },
    check: {
      prompt:
        "A student accidentally lines up a bean pod at the 2 cm mark instead of the 0 cm mark, and the far tip reaches 10 cm. Why is writing '10 cm' inaccurate?",
      choices: [
        "Because bean pods can only be measured in meters",
        "Because rulers never work on curved plants",
        "Because starting at 2 cm adds 2 extra empty centimeters; the pod is actually 8 cm long",
      ],
      correct: 2,
    },
    reteach:
      "Put your fingertip on the zero line of your centimeter ruler before you even touch the object! Notice that some rulers have a tiny blank tip before the zero mark—always slide your object right onto the '0' line itself. Read straight down from the other end of the object, record the number plus 'cm' in your table, and compare the table rows: the biggest centimeter number is the longest object, and the smallest number is the shortest.",
    transfer: {
      setting: "classroom caterpillar habitat",
      prompt:
        "Over three weeks, the class records a growing bean sprout's stem height in a table: Week 1 = 3 cm, Week 2 = 8 cm, Week 3 = 15 cm. How much taller did the sprout grow from Week 1 to Week 3?",
      choices: [
        "18 cm taller",
        "5 cm taller",
        "12 cm taller",
      ],
      correct: 2,
    },
    show: {
      prompt:
        "You measure three classroom shells from the 0 cm mark and enter them in a table: Spiral shell = 6 cm, Fan shell = 11 cm, Clam shell = 8 cm. Which comparison accurately uses your table?",
      choices: [
        "The Fan shell is longest at 11 cm and is 5 cm longer than the shortest Spiral shell at 6 cm",
        "The Clam shell is longest at 8 cm because it sits at the bottom of the table",
        "All three shells measure the same length because they were measured with one ruler",
      ],
      correct: 0,
      rubric: {
        what: "Measure objects accurately in centimeters from the zero mark, record values in a table, and compare lengths",
        notYet: "Starts measuring away from the zero mark or misreads the table when comparing longest and shortest.",
        partly: "Measures and records lengths in centimeters, needing one cue to use the table to compare two objects.",
        yes: "Measures accurately from the 0 cm mark, records each value in a table, and compares longest and shortest correctly.",
      },
    },
  },

  "ngss.2-ess1-1": {
    materials: "Earth-event photo cards, short field-report cards, and Fast vs. Slow sorting mats",
    teach:
      "Earth's surface is always changing—yet different events happen on wildly different timescales! Some changes happen quickly in seconds, minutes, or days: an earthquake cracks a road in moments, a volcano erupts hot lava onto a slope, or a sudden landslide drops mud down a hill. Other Earth changes happen slowly over hundreds, thousands, or millions of years: a river gradually carves a deep rock canyon, or blowing wind gently wears a boulder smooth.",
    guided: {
      prompt:
        "A science book reports that a hillside soaked by heavy rain slid down across a trail in less than two minutes. Based on this source, how should we sort a landslide?",
      choices: [
        "A slow Earth change taking millions of years",
        "A weather pattern that never touches soil",
        "A quick Earth change happening in moments",
      ],
      correct: 2,
      hint: "Notice the source says the hillside moved in less than two minutes.",
    },
    practice: {
      prompt:
        "A park ranger poster explains that the Colorado River wore away tiny bits of stone every year for millions of years to carve the deep Grand Canyon. Which kind of Earth event formed the canyon?",
      choices: [
        "A rapid one-day earthquake",
        "A slow Earth change happening over a very long time",
        "A single afternoon thunderstorm",
      ],
      correct: 1,
    },
    sort: {
      prompt:
        "Use what we read in our class field-report cards to sort these four Earth events into Happens quickly or Happens slowly.",
      pairs: [
        ["Volcano erupting fresh lava onto an island", "Happens quickly"],
        ["Earthquake shaking and cracking ground", "Happens quickly"],
        ["River slowly carving a deep canyon", "Happens slowly"],
        ["Ocean waves gradually wearing away a rocky cliff", "Happens slowly"],
      ],
    },
    check: {
      prompt:
        "Two sources describe Earth changes: Source A shows a volcanic ash cloud rising over a mountain in one morning, while Source B shows a glacier scraping a valley wider over thousands of winters. What big idea do both sources show together?",
      choices: [
        "Some Earth events reshape land quickly while other events reshape land very slowly",
        "Every Earth change finishes before lunchtime on the same day",
        "Only cold ice can move rocks, and heat never changes land",
      ],
      correct: 0,
    },
    reteach:
      "Imagine watching a short video clip versus a giant stack of photo albums from your great-great-grandparents. A fast Earth change—like a flash flood washing out a dirt bank, a landslide, or an erupting volcano—could be filmed in a short clip because you can see the land shift right before your eyes! A slow Earth change—like wind carving a stone arch or rain wearing a mountain peak rounder—happens so gradually that you would need albums spanning thousands of years to spot the difference.",
    transfer: {
      setting: "national park visitor display",
      prompt:
        "At a park display, Ava reads two plaques: one says '1980 eruption reshaped the mountaintop in minutes,' and the second says 'Stream erosion deepened this rocky gorge over 50,000 years.' Which plaque describes a quick change?",
      choices: [
        "The 1980 volcanic eruption plaque",
        "The 50,000-year stream gorge plaque",
        "Neither plaque describes any change to Earth's land",
      ],
      correct: 0,
    },
    show: {
      prompt:
        "You sort 'flash flood carving a gully in one storm' under Quick Changes and 'wind wearing down a desert rock arch over thousands of years' under Slow Changes. Which piece of evidence best backs up your sorting?",
      choices: [
        "Rock arches are taller than gullies, so tall things are always slow",
        "Sources show a flash flood moves soil during one storm, while wind takes thousands of years to wear solid rock",
        "Water always moves slowly and air always moves quickly everywhere on Earth",
      ],
      correct: 1,
      rubric: {
        what: "Use evidence from sources to distinguish quick Earth events from slow Earth changes",
        notYet: "Sorts Earth events without yet referencing timescales or evidence from informational sources.",
        partly: "Sorts most Earth events into quick and slow groups, needing a cue to cite evidence from a source.",
        yes: "Accurately sorts quick and slow Earth events and supports the classification with evidence from sources.",
      },
    },
  },

  "ngss.2-ess2-1": {
    materials: "sand trays, spray bottles, watering cans, grass sod squares, small rocks, and craft-stick fences",
    teach:
      "Blowing wind and flowing water can carry soil and sand away—a process called erosion—which can wash out trails, fields, and beaches. Engineers design and test different solutions to slow down or block wind and water! On our classroom sand tray, we can compare designs fairly: one slope covered with rooted grass, one guarded by a row of stacked stones, and one left bare. By measuring how much sand stays put in each test, we can choose the strongest design with real evidence.",
    guided: {
      prompt:
        "We pour one cup of water down two tilted sand trays. On the bare sand tray, a deep gully washes to the bottom; on the tray planted with grass, the roots grip the soil and very little sand moves. Which design held the land better?",
      choices: [
        "The planted grass design, because roots held the sand in place",
        "The bare sand tray, because the water washed sand away smoothly",
        "Both trays held the exact same amount of sand",
      ],
      correct: 0,
      hint: "Compare how much sand stayed on the slope in each tray.",
    },
    practice: {
      prompt:
        "A beach town wants to keep strong ocean winds from blowing sand dunes onto a sidewalk. Two designs are tested with a classroom fan: Design 1 leaves dry sand open, and Design 2 places a slatted wooden fence and dune grass along the ridge. In the fan test, almost no sand blew past Design 2. Why did Design 2 work better?",
      choices: [
        "The fan turned off whenever it pointed at wooden slats",
        "The slatted fence made the sand heavier with glue",
        "The fence blocked the wind and the grass roots anchored the sand grains",
      ],
      correct: 2,
    },
    sort: {
      prompt:
        "Look at four backyard slope choices tested with poured water. Sort each design into Helps slow erosion or Lets water wash soil away.",
      pairs: [
        ["Planting thick grass with tangled roots", "Helps slow erosion"],
        ["Stacking a stepped wall of heavy stones", "Helps slow erosion"],
        ["Removing every plant to leave bare loose dirt", "Lets water wash soil away"],
        ["Aiming a steep smooth hose trough straight down bare mud", "Lets water wash soil away"],
      ],
    },
    check: {
      prompt:
        "Two engineering teams tested barriers against a poured pitcher of water on a sand hill. Team A's loose paper wall got soggy and collapsed; Team B's row of heavy gravel rocks slowed the water so most sand stayed behind the rocks. Which claim compares the designs accurately?",
      choices: [
        "Team A's paper wall worked best because paper is lighter to carry",
        "Team B's gravel wall held the sand better because heavy rocks stayed sturdy against flowing water",
        "Neither design needs testing because rocks and paper act alike in water",
      ],
      correct: 1,
    },
    reteach:
      "Picture a steep sandcastle hill when rain starts falling. If nothing covers the sand, raindrops knock loose grains straight down into a muddy puddle. Now test two protectors: spread tangled plant roots across one side, and stack sturdy stepping-stones along the other. Roots weave through dirt like underground fingers gripping the soil, while stone walls break the water's rush into gentle trickles. Good engineers always test at least two ideas and check the sand pile afterward to see which one kept more land in place.",
    transfer: {
      setting: "park hiking trail",
      prompt:
        "After spring rains, a sloped dirt path in the neighborhood park keeps washing into deep ruts. The park team compares laying heavy wooden logs across the slope with mulch versus raking the loose dirt smooth again. Which choice should they pick based on erosion science?",
      choices: [
        "Raking the bare dirt smooth again so rain can rush straight down",
        "Placing anchored wooden steps and mulch to break water flow and hold soil",
        "Pouring dry sandbox sand on top of the steep slope",
      ],
      correct: 1,
    },
    show: {
      prompt:
        "You test two sand-tray solutions under the same gentle watering can: Design X uses three rows of toothpicks spaced wide apart and loses half the hill; Design Y uses a rock wall backed by rooted clover and loses almost no sand. Which recommendation uses test evidence?",
      choices: [
        "Pick Design X because toothpicks are easier to count than clover leaves",
        "Use neither design because water can never be slowed down on a slope",
        "Pick Design Y because the test showed the rock wall and roots kept almost all the sand in place",
      ],
      correct: 2,
      rubric: {
        what: "Compare erosion-control designs using test observations and explain which better protects land",
        notYet: "Chooses a design based on appearance without referring to how wind or water moved the sand.",
        partly: "Identifies the stronger design from the test, needing a cue to explain why it held the land better.",
        yes: "Accurately compares two erosion-control designs and cites test evidence explaining why the winning design worked better.",
      },
    },
  },

  "ngss.2-ess2-2": {
    materials: "modeling clay, blue yarn, cardboard trays, landform picture cards, and map legend keys",
    teach:
      "Earth's surface has many shapes of land and kinds of water, and we can build maps and 3D models to show right where each one sits! Tall peaked mountains and rounded hills rise high above flat plains and low valleys between slopes. Water gathers in winding rivers that flow toward wide oceans, or fills lakes and ponds surrounded by land on every side—while an island is land surrounded completely by water! A clear legend helps anyone read every landform and water body on our map.",
    guided: {
      prompt:
        "In Maya's clay landscape model, a narrow ribbon of blue yarn winds down from tall clay peaks through a low space between two ridges and empties into a wide blue paper sea. What body of water does the winding blue yarn show?",
      choices: [
        "A completely enclosed pond",
        "A flowing river",
        "A flat grassy plain",
      ],
      correct: 1,
      hint: "Notice the water flows in a narrow winding path from high land down to the sea.",
    },
    practice: {
      prompt:
        "Noah wants to add a small island inside the lake on his clay-and-paper map. How should he shape and place the island so it matches a real island?",
      choices: [
        "Make a narrow blue line running between two brown hills",
        "Spread brown clay all the way around the outside edge of the blue lake",
        "Place a patch of brown clay completely surrounded by blue water on all sides",
      ],
      correct: 2,
    },
    sort: {
      prompt:
        "Our class map key includes four shapes of land and water. Match each description to the correct landform or body of water.",
      pairs: [
        ["Low land nestled between hills or mountains", "Valley"],
        ["Wide stretch of mostly flat open land", "Plain"],
        ["Body of water surrounded by land on all sides", "Lake"],
        ["Very high land rising to a steep peak", "Mountain"],
      ],
    },
    check: {
      prompt:
        "Look at a map showing brown triangles in the north, a flat green area in the middle, and a huge blue area along the entire southern edge labeled 'Pacific.' Which features are mapped?",
      choices: [
        "Mountains in the north, a flat plain in the middle, and an ocean to the south",
        "An ocean in the north, mountains in the middle, and a tiny puddle to the south",
        "Only rivers with zero landforms anywhere on the map",
      ],
      correct: 0,
    },
    reteach:
      "Shape Earth's land and water right in a pie pan with playdough! Pinch a tall point up high—that is a mountain. Make a gentler rounded bump—that is a hill. Notice the dip resting between two hills—that low path is a valley, and the smooth flat section beside it is a plain. Pour blue beads into a round bowl in the dough for a lake, lay a skinny ribbon for a river, and set one lonely dough mound inside the blue beads for an island!",
    transfer: {
      setting: "state park trail map",
      prompt:
        "Before a family hike, Leo reads a park map legend: wavy blue lines show streams, a blue oval shows Mirror Lake, and shaded brown rings show Pine Hill. Where should Leo look on the map to plan a walk around water surrounded completely by trees?",
      choices: [
        "Along the shaded brown rings at the peak of Pine Hill",
        "In the blank white margin outside the map border",
        "Along the path circling the blue oval marked Mirror Lake",
      ],
      correct: 2,
    },
    show: {
      prompt:
        "You build a map model of an area containing two tall hills, a valley running between them, a stream flowing down the valley, and a pond at the bottom. Which description shows your model accurately represents both shapes of land and kinds of water?",
      choices: [
        "My model uses one flat brown board with zero water shapes because hills and ponds look the same",
        "My model has two raised mounds for hills, a low path between them for the valley, a thin blue line for the flowing stream, and a closed blue circle for the pond",
        "My model puts the pond at the very tip of the tallest hill and skips the valley",
      ],
      correct: 1,
      rubric: {
        what: "Model or map an area showing recognizable shapes of landforms and bodies of water",
        notYet: "Draws shapes without yet distinguishing landforms from bodies of water or naming their kinds.",
        partly: "Models either landforms or bodies of water clearly, needing a cue to show and name both kinds on the map.",
        yes: "Models an area with accurate shapes for landforms and bodies of water and correctly identifies named features.",
      },
    },
  },

  "ngss.2-ess2-3": {
    materials: "classroom globe, world water photo cards, ice cubes, cup of water, and Solid vs. Liquid mats",
    teach:
      "Spin a classroom globe and notice how much blue covers our planet! Earth's water is found in huge salty oceans, fresh rivers, lakes, ponds, streams, underground spaces, and vast frozen ice sheets and glaciers near the cold poles and atop high mountains. Even more interesting, water on Earth exists in two forms you can touch and see on our planet's surface: flowing liquid water that pours and takes the shape of its basin, and frozen solid ice that holds its own hard shape!",
    guided: {
      prompt:
        "We look at two Earth photos: a flowing wide river in summer and a massive frozen glacier near the North Pole. What forms of water do these two photos show?",
      choices: [
        "Two kinds of melted rock with no water",
        "Both photos show liquid water pouring downhill",
        "Liquid water in the river and solid frozen water in the glacier",
      ],
      correct: 2,
      hint: "Think about which one flows freely and which one is frozen hard as ice.",
    },
    practice: {
      prompt:
        "Spinning the globe, Tessa points to the white frozen region at Antarctica at the very bottom and asks whether any water exists there. What is the scientifically accurate answer?",
      choices: [
        "Yes—Antarctica holds huge amounts of Earth's water frozen as solid ice",
        "No—white areas on a globe mean completely dry sandy deserts",
        "No—water can only exist as warm liquid inside oceans",
      ],
      correct: 0,
    },
    sort: {
      prompt:
        "Look at four places where Earth's water is found. Sort each one into Liquid water or Solid water (ice).",
      pairs: [
        ["The wide Atlantic Ocean", "Liquid water"],
        ["A rushing mountain stream", "Liquid water"],
        ["A thick polar glacier", "Solid water (ice)"],
        ["A frozen winter pond topped with thick ice", "Solid water (ice)"],
      ],
    },
    check: {
      prompt:
        "A second-grade class lists where water is found on Earth: oceans, rivers, lakes, glaciers, and snowy mountain peaks. Which statement accurately summarizes their findings?",
      choices: [
        "Water on Earth is found only inside backyard swimming pools",
        "Water on Earth is found in many places and exists as both liquid water and solid ice",
        "Earth's oceans are solid ice all year long near the equator",
      ],
      correct: 1,
    },
    reteach:
      "Hold an ice cube in one hand and look at a clear cup of water on the desk. They are both the exact same substance—water! Out on Earth, warm and mild places keep water liquid so it fills oceans, ponds, lakes, and winding rivers. In freezing cold places like the Arctic, Antarctica, and snowy high mountain peaks, cold temperatures freeze water into solid glaciers, sea ice, and icebergs. When you look at a world map, both the deep blue seas and the icy white poles show Earth's water.",
    transfer: {
      setting: "winter mountain weather report",
      prompt:
        "During a snowy January week, a park webcam shows a shallow pond frozen solid with ice skaters gliding on top, while a deep warm spring nearby keeps bubbling as flowing water. What does the webcam demonstrate about Earth's water?",
      choices: [
        "Earth's water can exist as solid ice in freezing spots and as liquid water where it stays warmer",
        "Once water freezes into ice, it is no longer made of water",
        "Rivers and ponds disappear from Earth completely during winter",
      ],
      correct: 0,
    },
    show: {
      prompt:
        "Your partner marks oceans, lakes, rivers, and polar ice caps on a world map and wants to add one summary sentence underneath. Which sentence accurately describes where Earth's water is and what forms it takes?",
      choices: [
        "Earth's water sits only in tiny ponds and never freezes into solid form",
        "All of Earth's water stays frozen inside glaciers except when it rains",
        "Water is found across Earth in oceans, lakes, rivers, and polar ice, existing as both liquid and solid",
      ],
      correct: 2,
      rubric: {
        what: "Identify where water is found on Earth and classify examples as liquid or solid",
        notYet: "Names one water body without yet recognizing frozen ice as Earth's water or distinguishing solid from liquid.",
        partly: "Lists several places water is found on Earth, needing a prompt to sort examples into solid and liquid forms.",
        yes: "Identifies multiple locations of Earth's water on a map or globe and accurately classifies liquid and solid water.",
      },
    },
  },

  "ngss.2-ls2-1": {
    materials: "matched bean seedlings in identical pots, watering droppers, dark cardboard box, and height rulers",
    teach:
      "How do scientists prove for sure whether plants really need both sunlight and water to grow? We run a fair test using matched plants! Put two identical healthy bean plants in the same soil and same-size cups. To test sunlight, give BOTH plants the same amount of water, place Plant A on a bright sunny sill, and cover Plant B inside a dark cabinet. Changing only one thing at a time lets us know for sure what caused any change we see over the next week.",
    guided: {
      prompt:
        "Our class wants to test whether bean sprouts need water to stay healthy. We put both Plant A and Plant B on the exact same sunny windowsill. What is the only thing we should change between the two pots?",
      choices: [
        "Give Plant A regular water and give Plant B no water at all",
        "Put Plant B in a dark closet AND stop watering it at the same time",
        "Plant a cactus in Pot A and a bean seed in Pot B",
      ],
      correct: 0,
      hint: "In a fair test, keep sunlight the same and change only water.",
    },
    practice: {
      prompt:
        "After ten days in our fair sunlight test, both plants received water every two days. The sunlit plant stood 14 cm tall with dark green leaves, while the dark-closet plant turned pale yellow and drooped. What do these observations show?",
      choices: [
        "Plants grow greener in pitch darkness than in sunshine",
        "Plants need sunlight to grow sturdy and green",
        "Water is the only thing any plant ever needs",
      ],
      correct: 1,
    },
    sort: {
      prompt:
        "We set up a fair test of whether plants need sunlight. Sort each detail into Keep the same for both plants or Change on purpose to test.",
      pairs: [
        ["Amount of water poured into each pot", "Keep the same"],
        ["Type of plant and size of pot", "Keep the same"],
        ["Putting Pot A on the sunny sill", "Change on purpose"],
        ["Putting Pot B inside a dark box", "Change on purpose"],
      ],
    },
    check: {
      prompt:
        "Eli puts Plant 1 in a sunny spot with water and Plant 2 in a dark basement with zero water. When Plant 2 wilts, why can Eli NOT tell whether it was missing light or missing water that caused it?",
      choices: [
        "Because Eli forgot to measure the basement doorway",
        "Because plants never grow indoors near windows",
        "Because Eli changed both light and water at the same time instead of testing one at a time",
      ],
      correct: 2,
    },
    reteach:
      "Think of a fair plant test like comparing two twin runners wearing matching shoes. If you want to test water alone, give both twin seedlings the same sunshine and soil—water one cup, skip water on the other, and watch! If you want to test sunlight alone, give both twin seedlings the same water and soil—put one in sun, hide the other in the dark, and watch! When both tests finish, your class data proves that healthy plants need BOTH sunlight and water.",
    transfer: {
      setting: "home porch herb pot",
      prompt:
        "At home, Priya notices her basil plant sitting inside a shady bookshelf has pale, drooping leaves even though she waters the damp soil every morning. Using our classroom plant-test evidence, what change will best help her basil recover?",
      choices: [
        "Pour three extra cups of water into the soaked soil",
        "Move the basil pot to a bright sunny window while keeping regular watering",
        "Cover the basil pot with a cardboard lid so it rests in darkness",
      ],
      correct: 1,
    },
    show: {
      prompt:
        "Your group ran two separate fair tests: the unwatered sunlit plant dried up and wilted, and the watered dark-box plant turned pale and weak, while the plant with sun and water grew lush and tall. What conclusion do your recorded results prove?",
      choices: [
        "Plants need both sunlight and water to grow strong and healthy",
        "Plants need sunlight only and can grow for months without any water",
        "Plants grow best when kept away from sunlight and water",
      ],
      correct: 0,
      rubric: {
        what: "Plan a fair test changing only light or only water and use plant growth evidence to show plant needs",
        notYet: "Changes multiple conditions at once or states what plants need without referring to test observations.",
        partly: "Sets up a fair comparison or describes plant changes, needing a cue to link the recorded results to plant needs.",
        yes: "Sets up a fair test varying one condition at a time and uses recorded growth data to prove plants need sunlight and water.",
      },
    },
  },

  "ngss.2-ls2-2": {
    materials: "fuzzy pipe cleaners, cotton swabs, yellow cornmeal pollen, paper flowers, and Velcro-tape seeds",
    teach:
      "Plants cannot walk across a meadow to spread their seeds or carry pollen to a neighbor flower, so many plants depend on animals to help! When a fuzzy bee visits a flower to sip sweet nectar, powdery pollen sticks to the bee's hairs and rubs off onto the next flower it visits, helping the plant make seeds. Later, hooked burrs cling to a passing fox's fur and drop off miles away, or a squirrel buries acorns in new soil. Today we can build simple classroom models that copy these animal helpers!",
    guided: {
      prompt:
        "To model a honeybee pollinating flowers, Maya dips a fuzzy chenille pipe cleaner into yellow cornmeal inside Paper Flower 1 and then brushes it onto Paper Flower 2. What part of a real bee does the fuzzy pipe cleaner copy?",
      choices: [
        "The bee's sharp stinger protecting the hive",
        "The bee's heavy wooden nest box",
        "The bee's fuzzy hairy body that picks up and drops pollen",
      ],
      correct: 2,
      hint: "Think about what texture grabs powdery pollen grains as a bee visits blossoms.",
    },
    practice: {
      prompt:
        "Noah wraps a fuzzy wool sock around his hand and brushes past a tray of hooked burdock seeds. Five seeds cling to the wool and fall off across the room when he shakes his hand. Which real animal behavior did Noah's model copy?",
      choices: [
        "A squirrel swimming underwater with rocks",
        "A furry mammal carrying hooked burrs on its coat and dropping them in a new place",
        "A songbird building a mud cup high on a ledge",
      ],
      correct: 1,
    },
    sort: {
      prompt:
        "Match each classroom model to the real way animals help plants reproduce or spread.",
      pairs: [
        ["Cotton swab moving chalk dust between paper blooms", "Bee or butterfly pollinating flowers"],
        ["Fuzzy glove catching hooked Velcro seeds", "Animal fur dispersing sticky burrs"],
        ["Tweezers carrying bean seeds to hide in cup soil", "Squirrel burying acorns in new spots"],
        ["Spoon scooping bead seeds out of a squishy berry model", "Bird eating fruit and dropping seeds far away"],
      ],
    },
    check: {
      prompt:
        "A student tries to model a pollinator using a smooth slick plastic straw, and almost no powdery chalk pollen sticks to it when moving between paper flowers. How could the student redesign the model to work more like a real bee?",
      choices: [
        "Wrap soft fuzzy cotton or a pipe cleaner around the tip so pollen grains cling and transfer",
        "Dip the straw in cold water and wipe all the chalk off the flowers",
        "Use a longer smooth metal rod with nothing on the end",
      ],
      correct: 0,
    },
    reteach:
      "Let us walk through two simple plant-helper jobs! Job one is pollination: rub a fuzzy cotton ball inside a cup dusted with yellow cornmeal, then tap it inside a clean paper flower—see the yellow dust left behind? That copies a bee moving pollen so flowers can make seeds. Job two is seed dispersal: stick tiny hook-and-loop seeds onto a plush toy dog and walk it to the far end of the table before shaking them off. That copies furry animals carrying seeds to fresh sunny soil where new plants can sprout!",
    transfer: {
      setting: "autumn nature trail",
      prompt:
        "Walking back from a meadow trail, Tessa notices tiny prickly burrs stuck tightly to her fleece jacket sleeves and pulls them off near the park gate. Which plant-and-animal interaction did Tessa accidentally mimic?",
      choices: [
        "A pollinator sipping flower nectar through a long tongue",
        "A woodpecker drumming holes into dead bark",
        "A furry animal carrying hooked seeds away from the parent plant to a new spot",
      ],
      correct: 2,
    },
    show: {
      prompt:
        "You design a handheld model with a soft pompom taped to a craft stick. When you press it into Flower A's cornmeal and tap Flower B, yellow grains stick to Flower B's center. How do you explain what your model shows?",
      choices: [
        "The soft pompom copies fuzzy bee hairs picking up pollen from one flower and carrying it to another",
        "The craft stick shows how tree roots drink rainwater underground",
        "The cornmeal shows how wind blows big heavy rocks up a hill",
      ],
      correct: 0,
      rubric: {
        what: "Build or evaluate a model that mimics how an animal pollinates flowers or disperses seeds",
        notYet: "Moves materials without yet connecting the model's feature to an animal pollinating or spreading seeds.",
        partly: "Uses a working model to move pretend pollen or seeds, needing a prompt to name the animal behavior it copies.",
        yes: "Demonstrates a working pollination or seed-dispersal model and clearly explains the matching animal behavior.",
      },
    },
  },

  "ngss.2-ls4-1": {
    materials: "habitat field tally clipboards, magnifying lenses, hula-hoop sampling rings, and organism photo guides",
    teach:
      "A habitat is the natural neighborhood where plants and animals find the food, water, and shelter they need—and different habitats hold very different kinds and numbers of living things! If our class lays a sampling hoop on a mowed schoolyard lawn and a second hoop inside a leafy wildflower garden, we can count how many DIFFERENT kinds of living things live in each spot. Scientists call this variety of life biodiversity, and comparing counts shows why some habitats bustle with more kinds of organisms than others.",
    guided: {
      prompt:
        "Our class counts organisms inside two schoolyard spots. Spot A (plain paved edge) has 2 kinds of living things: dandelions and ants. Spot B (mulched flower bed) has 7 kinds: daisies, clover, worms, ladybugs, bees, pill bugs, and spiders. Which habitat shows greater variety of life?",
      choices: [
        "Spot B, the mulched flower bed with 7 different kinds of living things",
        "Spot A, because dandelions are bright yellow",
        "Both spots have the exact same variety of life",
      ],
      correct: 0,
      hint: "Compare how many different kinds of plants and animals were recorded in Spot A versus Spot B.",
    },
    practice: {
      prompt:
        "Sam compares a field guide of a hot dry desert with a field guide of a lush freshwater pond. He notices cacti and horned lizards in the desert, while water lilies, frogs, dragonflies, and catfish live at the pond. What pattern do his observations show?",
      choices: [
        "Every single plant and animal on Earth lives in the exact same habitat",
        "Fish and frogs live happily inside dry sandy desert dunes",
        "Different habitats support different kinds of plants and animals suited to living there",
      ],
      correct: 2,
    },
    sort: {
      prompt:
        "Match each observed living thing to the habitat where scientists are most likely to record it.",
      pairs: [
        ["Cactus with thick water-storing stem", "Dry sandy desert"],
        ["Water lily with floating flat pads", "Freshwater pond"],
        ["Barnacle clinging to wet coastal stones", "Rocky ocean tide pool"],
        ["Mossy fern growing in cool dappled shade", "Woodland forest floor"],
      ],
    },
    check: {
      prompt:
        "In a backyard survey, Group 1 counted 20 ants of the exact same kind on a brick patio. Group 2 counted 1 robin, 1 clover patch, 1 snail, 1 bee, and 1 maple sapling under a bush. Which spot had more KINDS of living things?",
      choices: [
        "The brick patio, because 20 is a bigger total count even though all 20 are ants",
        "Under the bush, because it had 5 different kinds of living things instead of just 1 kind",
        "Neither spot had any plants or animals",
      ],
      correct: 1,
    },
    reteach:
      "Counting variety in a habitat is like counting flavors in an ice-cream shop—not just total scoops! If Shop A has ten scoops of plain vanilla, that is only 1 kind. If Shop B has one scoop each of vanilla, berry, mango, and mint, that is 4 different kinds! When we compare a grassy field and a mossy log, tally each NEW kind of plant, insect, bird, or worm you spot, then count the rows on your chart to see which habitat supports a wider variety of life.",
    transfer: {
      setting: "community nature center",
      prompt:
        "At a nature center, two observation boards sit side by side: the Mowed Grass Lawn board lists 3 kinds of organisms (grass, clover, earthworm), and the Wetland Marsh board lists 9 kinds (cattails, reeds, frogs, turtles, dragonflies, minnows, ducks, snails, water lilies). Which statement accurately compares the two habitats?",
      choices: [
        "The wetland marsh supports more kinds of living things than the mowed grass lawn",
        "The mowed grass lawn holds three times as many species as the marsh",
        "Turtles and minnows live in mowed grass lawns just as often as marshes",
      ],
      correct: 0,
    },
    show: {
      prompt:
        "You tally living things in two habitats on your clipboard: School Garden (tomatoes, marigolds, bees, ants, worms, beetles = 6 kinds) and Gravel Walkway (crabgrass, ants = 2 kinds). Which conclusion accurately uses your field records?",
      choices: [
        "Ants only live on gravel and never visit gardens",
        "The school garden had a greater variety of life, with 6 different kinds observed compared to 2 kinds on the gravel walkway",
        "Both habitats supported the exact same number of living things",
      ],
      correct: 1,
      rubric: {
        what: "Record kinds of plants and animals in two habitats and compare the diversity of life between them",
        notYet: "Lists a few animals without comparing the number of different kinds between two habitats.",
        partly: "Records organisms in both habitats, needing one prompt to count and compare the variety of kinds.",
        yes: "Accurately tallies distinct plants and animals in two habitats and uses the records to compare their diversity.",
      },
    },
  },

  "ngss.2-ps1-1": {
    materials: "material sample bags with sandpaper, silk cloth, wooden cubes, rubber bands, metal washers, and sponges",
    teach:
      "Everything around us is made of matter, and different materials have observable properties we can see and feel! We can test whether a material is hard or soft, rough or smooth, bendy or stiff, absorbent or waterproof, or solid versus liquid. Scientists group and classify materials by choosing one clear sorting rule—like putting all bendy items in one hoop and all stiff items in another—and recording each material's properties in an observation chart.",
    guided: {
      prompt:
        "Jaden touches a square of rough sandpaper, a smooth glass marble, a soft cotton ball, and a stiff wooden craft stick. If he sorts them by texture into Smooth versus Rough, which item belongs in the Rough group?",
      choices: [
        "The smooth glass marble",
        "The gritty square of sandpaper",
        "A shiny metal spoon",
      ],
      correct: 1,
      hint: "Think about which material feels scratchy and bumpy against your fingertips.",
    },
    practice: {
      prompt:
        "Elena groups a rubber band, a cotton shoelace, and a foam strip in Hoop 1, and places a ceramic tile, a metal nail, and a wooden block in Hoop 2. Which observable property rule did Elena use to classify these materials?",
      choices: [
        "Bendy (flexible) materials versus stiff (rigid) materials",
        "Living plants versus nonliving rocks",
        "Hot liquids versus frozen solids",
      ],
      correct: 0,
    },
    sort: {
      prompt:
        "Test four classroom materials at our table and match each one to its standout observable property.",
      pairs: [
        ["Dry kitchen sponge", "Soft and absorbent"],
        ["Clear glass marble", "Hard and smooth"],
        ["Thin rubber band", "Stretchy and flexible"],
        ["Piece of coarse sandpaper", "Rough and scratchy"],
      ],
    },
    check: {
      prompt:
        "A class pours water into a square cup and then into a tall round jar, watching the water spread to match each container's shape, while a wooden cube keeps its exact square shape in both cups. Which property difference did they observe?",
      choices: [
        "Both water and wood keep one stiff shape forever",
        "Wood flows smoothly like a puddle inside jars",
        "Water is a liquid that flows to fit its container, while wood is a solid that keeps its own shape",
      ],
      correct: 2,
    },
    reteach:
      "Run a quick four-sense scientist check (eyes and gentle hands—never tasting lab items!). First, look: what color and shine does it have? Second, touch: is it smooth like foil or rough like tree bark? Third, press gently: is it hard like a rock or soft like felt? Fourth, bend gently: does it flex like a silicone straw or stay stiff like a wooden ruler? Pick just ONE of those properties as your sorting rule so every single object lands clearly in the right group.",
    transfer: {
      setting: "home recycling bin",
      prompt:
        "Helping sort craft scraps at home, Leo wants to separate waterproof materials from materials that soak up water drops. He tests each scrap with one drop of water. Which sorting result is accurate?",
      choices: [
        "Paper towel and cotton cloth soak up water; plastic wrap and wax-coated cup repel water",
        "Plastic wrap soaks up water fast; cotton cloth stays completely dry",
        "Aluminum foil absorbs water drops while kitchen sponges repel water",
      ],
      correct: 0,
    },
    show: {
      prompt:
        "Your chart lists four materials: Copper coin (hard, shiny, stiff), Felt square (soft, fuzzy, bendy), Wooden dowel (hard, dull, stiff), Silicone bracelet (soft, smooth, bendy). Which pair belongs together if your sorting rule is 'Hard and stiff'?",
      choices: [
        "Felt square and silicone bracelet",
        "Copper coin and felt square",
        "Copper coin and wooden dowel",
      ],
      correct: 2,
      rubric: {
        what: "Describe observable properties of materials and classify a set using a clear sorting rule",
        notYet: "Groups materials without yet naming an observable property or places items that do not fit the rule.",
        partly: "Names properties of individual items, needing one prompt to sort a full set consistently by one rule.",
        yes: "Accurately observes, charts, and classifies materials using clear observable properties such as hardness, texture, or flexibility.",
      },
    },
  },

  "ngss.2-ps1-2": {
    materials: "material test charts, water droppers, paper towels, foil, plastic wrap, foam pads, and toy bridges",
    teach:
      "Once we test materials and record their properties in a chart, we can pick the very best material for a real job! Want to wipe up spilled juice? Look for the material whose test data shows the highest absorbency. Want to build a bridge for toy trucks? Pick the material that held the most washers without bending or tearing. Good scientists also explain why they rule out other materials by pointing right to the test chart.",
    guided: {
      prompt:
        "Our spill-test chart shows how many drops of water each material soaked up: Cotton cloth = 18 drops, Paper towel = 14 drops, Plastic bag = 0 drops. Which material fits the job of wiping up a big juice spill?",
      choices: [
        "Cotton cloth, because it soaked up the most drops (18) in our test",
        "Plastic bag, because 0 drops soaked into it",
        "Any material works equally well for wiping spills",
      ],
      correct: 0,
      hint: "Look for the material that absorbed the highest number of water drops on the chart.",
    },
    practice: {
      prompt:
        "Next, we want to sew a raincoat to keep a teddy bear completely dry in a spray-bottle rain test. Using the same chart (Cotton cloth = 18 drops soaked, Paper towel = 14 drops soaked, Plastic sheet = 0 drops soaked), which material should we reject first, and why?",
      choices: [
        "Reject the plastic sheet because water beaded right off its surface",
        "Keep the paper towel because soggy paper keeps teddy bears warm",
        "Reject the cotton cloth because it soaked up 18 drops and would let rain through",
      ],
      correct: 2,
    },
    sort: {
      prompt:
        "Match each classroom engineering job to the material whose tested properties suit that job best.",
      pairs: [
        ["Cushioning a fragile egg during a drop", "Soft squishy foam padding"],
        ["Building a sturdy bridge for toy cars", "Stiff strong wooden craft sticks"],
        ["Making a raincoat to keep water out", "Waterproof flexible plastic sheet"],
        ["Cleaning up splashed paint water", "Absorbent thick kitchen sponge"],
      ],
    },
    check: {
      prompt:
        "Three bridge materials were tested by stacking metal washers until each bridge sagged: Tissue paper held 1 washer, Thin cardstock held 6 washers, Corrugated cardboard held 22 washers. Which material should the class choose for a heavy toy train bridge?",
      choices: [
        "Tissue paper, because 1 washer is simple to count",
        "Corrugated cardboard, because test data shows it supported 22 washers without sagging",
        "Thin cardstock, because it held fewer washers than cardboard",
      ],
      correct: 1,
    },
    reteach:
      "Choosing the right material is like picking shoes for the weather—you would never wear knit mittens as rain boots! Always read two things before deciding: first, what does the JOB require (waterproof? strong? stretchy? absorbent?); second, what did the TEST DATA show? Point to the winning row on the chart for your pick, then point to a weak row to explain why another material was ruled out.",
    transfer: {
      setting: "class picnic lunchbox",
      prompt:
        "Toby wants to pack a chilly ice pack inside a soft pouch that bends around his apple without tearing when damp. His test table shows: Paper bag (tears when damp), Hard metal tin (cannot bend), Flexible vinyl pouch (bends easily and stays strong when wet). Which choice does the data support?",
      choices: [
        "The paper bag, because paper bends even though it tears when damp",
        "The hard metal tin, because shiny metal never needs to bend",
        "The flexible vinyl pouch, because the chart shows it bends and resists wetness",
      ],
      correct: 2,
    },
    show: {
      prompt:
        "A shoe-grip chart records how steeply a ramp tilted before each material slipped: Felt slid at a low tilt, Wax paper slid almost immediately, and Bumpy rubber stayed put even at a steep tilt. Which design pick and rejection both match the test data?",
      choices: [
        "Pick wax paper for grip and reject bumpy rubber because it stayed still",
        "Pick bumpy rubber for best grip and reject wax paper because the data showed it slipped right away",
        "Pick felt and wax paper together because both slid down smoothly",
      ],
      correct: 1,
      rubric: {
        what: "Analyze material test data to choose the best material for a job and rule out unsuitable ones",
        notYet: "Chooses a material based on guess or favorite color without checking the recorded test chart.",
        partly: "Picks the best material from the chart, needing one cue to cite the data or explain why another material was ruled out.",
        yes: "Uses recorded test data to select the best material for a purpose and cites evidence ruling out an unsuitable material.",
      },
    },
  },

  "ngss.2-ps1-3": {
    materials: "sets of 12 interlocking plastic bricks, wooden pattern blocks, snap cubes, and before-and-after photo mats",
    teach:
      "Have you ever built a tall tower out of 10 wooden blocks, knocked it gently apart, and used those exact same 10 blocks to build a long bridge? In science, big objects are often made from smaller pieces put together! When you take an object apart and rearrange the very same pieces in a new way, you can create a totally different object—and every single piece is still there, unchanged, just organized into a brand-new design.",
    guided: {
      prompt:
        "Nora uses 8 red snap cubes and 4 blue snap cubes to build a little dog. She takes the dog apart and builds a flat boat using all 8 red cubes and all 4 blue cubes. What changed and what stayed the same?",
      choices: [
        "The shape of the object changed from dog to boat, while the 12 snap cubes stayed the same pieces",
        "Four blue cubes vanished while turning into the boat",
        "Both the pieces and the final object stayed identical",
      ],
      correct: 0,
      hint: "Compare the individual snap cubes before and after rebuilding.",
    },
    practice: {
      prompt:
        "Look at two photos on our science board: Photo 1 shows a rocket built from 2 triangles and 5 squares; Photo 2 shows a house built from the same 2 triangles and 5 squares. What science idea do these two photos prove?",
      choices: [
        "You must buy brand-new shapes every time you want a different object",
        "Taking an object apart destroys its smaller pieces forever",
        "A small set of the same pieces can be taken apart and rebuilt into a different object",
      ],
      correct: 2,
    },
    sort: {
      prompt:
        "Match each before-and-after rebuild from our classroom block center to what happened with the same set of pieces.",
      pairs: [
        ["10 wooden blocks stacked upright → laid flat in a tunnel", "Tower rebuilt into a bridge"],
        ["6 tangram tiles arranged as a cat → arranged as a sailboat", "Animal rebuilt into a boat"],
        ["15 interlocking bricks as a car → stacked into a robot", "Vehicle rebuilt into a figure"],
        ["8 toothpicks and clay balls as a cube → flat star frame", "3D frame rebuilt into a flat star"],
      ],
    },
    check: {
      prompt:
        "Owen builds a sturdy chair from 14 interlocking bricks, takes it apart, and lays the 14 pieces in a neat line. His friend asks if he can make a totally new object without adding any extra bricks. What is true?",
      choices: [
        "No, bricks that formed a chair can only ever connect back into a chair",
        "Yes, Owen can rearrange the same 14 bricks into a different shape like a stair or arch",
        "No, taking the chair apart makes the plastic bricks too small to snap together",
      ],
      correct: 1,
    },
    reteach:
      "Count 6 pattern blocks right onto your mat: four squares and two triangles. Put them together into a long train and snap a quick mental photo. Now slide those exact 6 pieces apart and push them into a little house with a triangle roof! Count them again: still four squares and two triangles—zero pieces added, zero pieces lost. The whole object looks completely new simply because you arranged the same building pieces in a fresh order.",
    transfer: {
      setting: "family kitchen woodcraft box",
      prompt:
        "At home, Rosa takes apart a wooden birdhouse kit made of 6 flat boards and 12 pegs and uses those exact boards and pegs to build a small open book tray for her desk. What observation best describes Rosa's project?",
      choices: [
        "The same small set of boards and pegs was disassembled and rebuilt into a brand-new useful object",
        "Wooden boards turn into metal when arranged into a book tray",
        "Rosa had to throw away the old boards because old parts cannot make new things",
      ],
      correct: 0,
    },
    show: {
      prompt:
        "Your partner shows before-and-after drawings of 9 craft sticks: first glued with removable clips into three small triangles, then unclipped and rebuilt into one big house outline with zero sticks left over. Which explanation matches this evidence?",
      choices: [
        "The craft sticks grew longer when clipped into a house",
        "An object made of a small set of pieces can be taken apart and reassembled into a new object while the pieces themselves stay the same",
        "Three triangles contain fewer craft sticks than one house outline",
      ],
      correct: 1,
      rubric: {
        what: "Demonstrate and explain that a small set of pieces can be disassembled and rebuilt into a different object",
        notYet: "Rebuilds pieces without yet explaining that the original pieces stayed the same while the object changed.",
        partly: "Builds two different objects from one set of pieces, needing a prompt to state that the pieces stayed unchanged.",
        yes: "Rebuilds one set of pieces into a new object and explains using before-and-after evidence that the pieces stayed the same.",
      },
    },
  },

  "ngss.2-ps1-4": {
    materials: "ice cubes, melted-and-refrozen crayon molds, baked muffin photos, toasted bread cards, and sorting mats",
    teach:
      "Heating and cooling can change materials in dramatic ways—and scientists test whether those changes can be undone! Some changes are reversible: if warm air melts solid ice into liquid water, cooling that water in a freezer turns it right back into solid ice; melted butter or chocolate hardens again when cooled. Other changes are irreversible: once heat bakes runny cake batter into a fluffy muffin, cooks a raw egg, or burns bread into black toast, cooling it down will never turn it back into what it was before!",
    guided: {
      prompt:
        "We leave a cup of frozen orange juice pop on a warm sunny table until it melts into liquid juice. If we pour that liquid juice back into the freezer overnight, what will happen?",
      choices: [
        "It will turn into a baked muffin",
        "It will freeze back into a solid juice pop, showing a reversible change",
        "It will stay warm liquid forever even below freezing",
      ],
      correct: 1,
      hint: "Think about whether cooling the melted juice undoes the melting.",
    },
    practice: {
      prompt:
        "Our class watches raw runny egg white turn firm and white in a warm skillet. Later we chill the cooked egg in a cold refrigerator for two hours, and it stays solid white. What evidence does this give?",
      choices: [
        "Cooking an egg is a reversible change that undoes itself in the fridge",
        "Eggs never change when heated in a pan",
        "Cooking an egg is an irreversible change that cannot be undone by cooling",
      ],
      correct: 2,
    },
    sort: {
      prompt:
        "Sort these four heating or cooling changes into Can be undone (reversible) or Cannot be undone (irreversible).",
      pairs: [
        ["Melting an ice cube into a puddle of water", "Can be undone (reversible)"],
        ["Melting a chocolate chip in warm hands", "Can be undone (reversible)"],
        ["Baking wet cake batter into a fluffy cake", "Cannot be undone (irreversible)"],
        ["Popping hard corn kernels into white popcorn", "Cannot be undone (irreversible)"],
      ],
    },
    check: {
      prompt:
        "A student melts small broken crayon pieces in a warm mold to make a star crayon, then lets the mold cool until the wax turns solid again. Which argument accurately describes this change?",
      choices: [
        "Melting and cooling crayon wax is reversible because cooling turns liquid wax back into solid wax",
        "Melting wax is irreversible because the star shape is pretty",
        "Cooling wax turns it into liquid water instead of crayon wax",
      ],
      correct: 0,
    },
    reteach:
      "Ask the 'Rewind Button' question whenever heat or cold changes something! Imagine pressing rewind by doing the opposite temperature: heat melted solid butter into a golden liquid—now cool it in the fridge, and rewind works! It turns solid butter again, so melting butter is reversible. Now try pressing rewind on burned black toast or a baked birthday cake: even if you put toast in the freezer all week, it never turns back into soft white dough. That means baking and burning are irreversible changes.",
    transfer: {
      setting: "family camping breakfast",
      prompt:
        "At a campsite, Dad melts a square of solid butter in one pan and toasts white bread golden-brown over the camp stove. When breakfast cools down in the crisp morning air, which observation proves which change is reversible and which is irreversible?",
      choices: [
        "The toasted bread turns back into soft white bread while the butter disappears into smoke",
        "Both the melted butter and the golden toast change back to exactly how they started",
        "The cooled butter hardens back into solid butter (reversible), while the cooled toast stays crunchy and brown (irreversible)",
      ],
      correct: 2,
    },
    show: {
      prompt:
        "Your classmate argues that ALL heating changes are permanent and can never be undone. Which observed example gives the strongest evidence against that claim?",
      choices: [
        "A baked pancake stayed fluffy after sitting on a cold plate",
        "A melted ice cube froze right back into solid ice when put back in the freezer",
        "A toasted marshmallow stayed brown and gooey after cooling",
      ],
      correct: 1,
      rubric: {
        what: "Argue with observed evidence whether a heating or cooling change is reversible or irreversible",
        notYet: "Calls a change reversible or irreversible without offering an observed example as evidence.",
        partly: "Sorts changes accurately into reversible and irreversible groups, needing one cue to state evidence supporting an argument.",
        yes: "Accurately distinguishes reversible from irreversible changes and uses an observed example as evidence for the claim.",
      },
    },
  },
};
