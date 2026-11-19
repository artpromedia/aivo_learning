/**
 * Wave 1 authored skill lessons — Math (Grades 1 & 2, 41 skills).
 *
 * Compiled into `math-g1-lessons-fall-2026.ts` and `math-g2-lessons-fall-2026.ts`
 * by `scripts/curriculum/k12-9-wave1-lesson-packs.mjs`.
 */
export const lessons = {
  // =========================================================================
  // GRADE 1 (18 skills)
  // =========================================================================

  "ccss.math.1.g.a.1": {
    materials: "cardboard shape cards, craft sticks, and a sorting mat",
    teach:
      "Every flat shape has defining attributes that truly make it that shape, like being completely closed and having a set number of straight sides or square corners. Other features, like color, size, or which way a card is turned, are non-defining because they can change without changing the shape itself. Build a closed shape with three craft sticks and turn it sideways — it is still a triangle!",
    guided: {
      prompt:
        "Look at a tall yellow triangle turned sideways and a tiny blue triangle sitting flat. Which feature really makes both of them triangles?",
      choices: [
        "Both are closed shapes with 3 straight sides",
        "Both are painted the same bright color",
        "Both sit flat on the bottom of the mat",
      ],
      correct: 0,
      hint: "Think about what stays true even if you spin a shape card around or color it blue.",
    },
    practice: {
      prompt:
        "Sam uses four craft sticks to build a rectangle, yet he leaves a wide opening between two stick ends. What must Sam fix so his build is a true four-sided shape?",
      choices: [
        "Paint all four sticks the same shade of green",
        "Join the stick ends so the shape is completely closed",
        "Turn the sorting mat sideways on the desk",
      ],
      correct: 1,
    },
    sort: {
      prompt:
        "Match each feature of a shape card to whether it defines the shape or does not define it.",
      pairs: [
        ["Having 3 straight sides", "Defining attribute"],
        ["Being a closed shape with no gaps", "Defining attribute"],
        ["Being colored bright orange", "Non-defining attribute"],
        ["Being tilted onto one corner", "Non-defining attribute"],
      ],
    },
    check: {
      prompt:
        "Three cards lie on the table: a tiny purple rectangle, a giant green rectangle turned tall, and an open four-stick gate. Which cards belong in the rectangle basket?",
      choices: [
        "Only the giant green rectangle turned tall",
        "Only the open four-stick gate",
        "Both closed rectangles of any size or color",
      ],
      correct: 2,
    },
    reteach:
      "Trace your finger all the way around a wooden triangle block from start to finish without lifting it — there are no open doors! Count its three straight sides out loud: one, two, three. Now spin the block upside down and set a larger triangle next to it. Color, size, and direction can all shift, while being closed with three straight sides always stays the same.",
    transfer: {
      setting: "In the art corner",
      prompt:
        "Mia cuts paper pennants for a classroom banner. Each pennant must be closed with exactly four straight sides and four square corners. Which paper piece fits her rule?",
      choices: [
        "A large blue triangle with three straight sides",
        "A small tilted red rectangle with four square corners",
        "A curved yellow half-circle cut from scrap paper",
      ],
      correct: 1,
    },
    show: {
      prompt:
        "Which description names ONLY defining attributes of a square?",
      choices: [
        "Closed shape with 4 equal straight sides and 4 square corners",
        "Big red cutout resting flat near the top of the page",
        "Small pencil drawing kept inside the left sorting tray",
      ],
      correct: 0,
      rubric: {
        what: "telling defining shape attributes from non-defining features",
        notYet:
          "Sorts shape cards only by color, size, or orientation without checking sides, corners, or closure.",
        partly:
          "Names the number of sides on upright shapes accurately, yet hesitates when a shape is tilted or resized.",
        yes: "Sorts and builds shapes by defining attributes such as closure, side count, and square corners regardless of color, size, or turn.",
      },
    },
  },

  "ccss.math.1.g.a.3": {
    materials: "paper circles, paper rectangles, and colored fraction tiles",
    teach:
      "When you fold a paper circle or rectangle right down the middle so both parts match evenly, you create two equal shares called halves. Fold it cleanly one more time and you create four equal shares called fourths, or quarters. Put one half beside one fourth of an identical paper circle and look closely: cutting the same whole into more equal shares always makes each single share smaller!",
    guided: {
      prompt:
        "You fold a paper square down the middle so both parts line up edge to edge. What are these two equal shares called?",
      choices: [
        "Two fourths of the square",
        "Two halves of the square",
        "Two unequal scraps of paper",
      ],
      correct: 1,
      hint: "Count how many matching shares you made with one single fold across the middle.",
    },
    practice: {
      prompt:
        "Leo cuts a round paper waffle straight across and then straight up and down so all four pieces match in size. What is the name for one of those pieces?",
      choices: [
        "One whole paper waffle",
        "One half of the waffle",
        "One fourth of the waffle",
      ],
      correct: 2,
    },
    sort: {
      prompt:
        "Match each shape-cutting description to the equal-share name that fits it.",
      pairs: [
        ["A rectangle folded into 2 matching strips", "Halves"],
        ["A circle split into 4 matching wedges", "Fourths"],
        ["One share out of 4 equal pieces", "One quarter"],
        ["A cracker snapped into 1 tiny crumb and 1 huge chunk", "Unequal shares"],
      ],
    },
    check: {
      prompt:
        "Two paper granola bars are the exact same size. Bar A is cut into two equal halves, and Bar B is cut into four equal fourths. Which bar has smaller pieces?",
      choices: [
        "Bar B cut into fourths has smaller pieces",
        "Bar A cut into halves has smaller pieces",
        "Both bars have pieces of the exact same size",
      ],
      correct: 0,
    },
    reteach:
      "Place two matching paper circles side by side on your mat. Fold the first circle once to show two large halves. Fold the second circle twice to show four fourths. Lay one fourth directly on top of one half — you can see room for a second fourth right beside it! Cutting one whole into more equal shares always makes each individual piece smaller.",
    transfer: {
      setting: "At the snack table",
      prompt:
        "Four friends want to share one rectangular cheese sandwich fairly so every person gets an equal piece. How should they slice the sandwich?",
      choices: [
        "Into 2 equal halves down the center",
        "Into 1 big middle square and 3 tiny crust strips",
        "Into 4 equal fourths so each friend gets one quarter",
      ],
      correct: 2,
    },
    show: {
      prompt:
        "Ava cuts a round pizza into two equal shares for two people, while Ben cuts an identical round pizza into four equal shares for four people. Who gets a bigger single slice?",
      choices: [
        "Ben, because four is a greater number than two",
        "Ava, because fewer equal shares make each slice larger",
        "Both children receive slices of the exact same size",
      ],
      correct: 1,
      rubric: {
        what: "partitioning circles and rectangles into halves and fourths and comparing share sizes",
        notYet:
          "Splits shapes into unequal parts or predicts that fourths are bigger than halves because four is greater than two.",
        partly:
          "Folds and names halves and fourths accurately, and compares share sizes with a concrete paper overlay.",
        yes: "Splits circles and rectangles into equal halves and fourths, names the shares accurately, and explains why more shares create smaller pieces.",
      },
    },
  },

  "ccss.math.1.md.a.1": {
    materials: "three ribbons of different lengths, a crayon, a glue stick, and a piece of yarn",
    teach:
      "To order three objects by length, line up one end of all three items right along the same starting edge so the comparison is fair. Sometimes two items cannot be placed side by side, like a tall shelf and a hallway mat. Then use a third helper object, such as a strip of yarn: if the shelf is longer than the yarn, and the yarn is longer than the mat, then the shelf is longer than the mat!",
    guided: {
      prompt:
        "A paper clip, a crayon, and a paintbrush are lined up at the left edge of a mat. The paper clip stops earliest and the paintbrush reaches farthest. Which list orders them from shortest to longest?",
      choices: [
        "Paintbrush, crayon, paper clip",
        "Crayon, paper clip, paintbrush",
        "Paper clip, crayon, paintbrush",
      ],
      correct: 2,
      hint: "Begin with the shortest item and move step by step to the item that stretches farthest.",
    },
    practice: {
      prompt:
        "Three ribbons line up evenly on the desk. The blue ribbon reaches farthest, the yellow ribbon stops soonest, and the red ribbon falls between them. Which list runs from longest to shortest?",
      choices: [
        "Blue ribbon, red ribbon, yellow ribbon",
        "Yellow ribbon, red ribbon, blue ribbon",
        "Red ribbon, blue ribbon, yellow ribbon",
      ],
      correct: 0,
    },
    sort: {
      prompt:
        "Use the helper object in each clue to match the clue with the true length conclusion.",
      pairs: [
        ["Table is longer than yarn; yarn is longer than book", "Table is longer than book"],
        ["Chalk is shorter than straw; straw is shorter than flute", "Chalk is shorter than flute"],
        ["Boot matches ribbon; tray is longer than ribbon", "Tray is longer than boot"],
        ["Marker is shorter than stick; stick matches notebook", "Marker is shorter than notebook"],
      ],
    },
    check: {
      prompt:
        "A classroom cubby cannot be carried next to a reading bench. Kai cuts a string to compare them. The cubby is longer than the string, and the reading bench is shorter than the string. Which one is longer?",
      choices: [
        "The reading bench is longer than the cubby",
        "The classroom cubby is longer than the reading bench",
        "The helper string is longer than both items",
      ],
      correct: 1,
    },
    reteach:
      "Draw a bold vertical starting line on a sheet of paper and touch the left ends of a spoon, a straw, and a pencil right onto that line so you can compare them cleanly. When two objects stay in different parts of the room, carry one piece of yarn between them. Mark whether each item is longer or shorter than the yarn, then place the yarn right in the middle of your mental lineup.",
    transfer: {
      setting: "In the block center",
      prompt:
        "Maya checks whether a wooden bridge will fit inside a storage bin across the room by holding a craft stick next to each. The bin is longer than the stick, and the bridge is shorter than the stick. What does Maya discover?",
      choices: [
        "The bridge is shorter than the bin and will fit inside",
        "The bridge is longer than the bin and cannot fit",
        "The craft stick is longer than the storage bin",
      ],
      correct: 0,
    },
    show: {
      prompt:
        "Eli compares a fern leaf and a pinecone with a purple straw. The fern leaf is longer than the purple straw, and the pinecone is shorter than the purple straw. Which order runs from shortest to longest?",
      choices: [
        "Fern leaf, purple straw, pinecone",
        "Purple straw, pinecone, fern leaf",
        "Pinecone, purple straw, fern leaf",
      ],
      correct: 2,
      rubric: {
        what: "ordering three objects by length and comparing two objects through a third helper object",
        notYet:
          "Places objects in order without aligning starting ends or guesses between separated items without using the helper object.",
        partly:
          "Orders three aligned items accurately and uses a helper object when guided to place the helper between the two items.",
        yes: "Orders three lengths accurately in either direction and compares two separated objects reliably through a third helper object.",
      },
    },
  },

  "ccss.math.1.md.a.2": {
    materials: "linking cubes, identical paper clips, and a basket of classroom tools",
    teach:
      "To measure length accurately with repeated units like cubes or paper clips, follow three clear habits. First, choose units that are all the exact same size. Second, start flush with one edge of the object and finish flush with the far edge. Third, set the units in a straight row touching end to end with zero gaps and zero overlaps, then count how many whole units fit.",
    guided: {
      prompt:
        "Noah lays 6 identical linking cubes along a glue stick from bottom edge to top cap with no gaps and no overlaps. How long is the glue stick?",
      choices: [
        "6 linking cubes long",
        "5 linking cubes long",
        "8 linking cubes long",
      ],
      correct: 0,
      hint: "Because every same-size cube touches cleanly from end to end, count the exact cubes placed.",
    },
    practice: {
      prompt:
        "Zoe measures her pencil with paper clips, yet leaves wide open spaces between clips so only 4 clips fit. Why does 4 clips not tell the pencil's true length?",
      choices: [
        "Metal paper clips cannot measure wooden pencils",
        "Lining clips up in a straight row makes the count too small",
        "Empty gaps leave unmeasured space, making the count too small",
      ],
      correct: 2,
    },
    sort: {
      prompt:
        "Match each student's measuring setup to the measuring feedback that helps most.",
      pairs: [
        ["7 identical cubes touching end to end edge to edge", "Measured accurately"],
        ["Open spaces sitting between the paper clips", "Close the gaps"],
        ["One eraser stacked partway on top of the next", "Remove the overlaps"],
        ["Two small clips mixed with three giant clips", "Use same-size units"],
      ],
    },
    check: {
      prompt:
        "Dev measures a bookmark with square tiles, yet he starts one tile inside the left edge and overlaps two tiles near the middle. How should Dev fix his measurement?",
      choices: [
        "Mix big tiles and tiny beads along the bookmark",
        "Start right at the left edge and lay same-size tiles end to end with no overlaps",
        "Leave small spaces between every tile so they stretch farther",
      ],
      correct: 1,
    },
    reteach:
      "Imagine your linking cubes are train cars linked tightly along a straight track. If two cars drift apart, a gap breaks the track. If one car climbs on top of another, an overlap squishes the track. Hook same-size cube cars neatly from the very start of your notebook edge to the very end, and tap each car once as you count.",
    transfer: {
      setting: "At the science table",
      prompt:
        "Priya measures a bean sprout using identical wooden beads laid end to end from soil to leaf tip with zero gaps. She lays 5 beads and adds 3 more beads to reach the tip. How long is the sprout?",
      choices: [
        "5 wooden beads long",
        "7 wooden beads long",
        "8 wooden beads long",
      ],
      correct: 2,
    },
    show: {
      prompt:
        "Three friends measure the same crayon with identical centimeter cubes. Amir places 9 cubes end to end cleanly. Bea leaves spaces and counts 7 cubes. Carl overlaps cubes and counts 11 cubes. Whose count is accurate?",
      choices: [
        "Amir's measurement of 9 cubes",
        "Bea's measurement of 7 cubes",
        "Carl's measurement of 11 cubes",
      ],
      correct: 0,
      rubric: {
        what: "measuring length end to end with repeated same-size units without gaps or overlaps",
        notYet:
          "Leaves spaces, overlaps units, or combines mixed-size units while measuring without adjusting.",
        partly:
          "Lays same-size units cleanly when cued at the starting edge and spots obvious gaps on a sample picture.",
        yes: "Measures lengths accurately end to end using same-size units with zero gaps or overlaps and explains how to fix measuring errors.",
      },
    },
  },

  "ccss.math.1.md.c.4": {
    materials: "tally cards, connecting cubes, and a three-category data mat",
    teach:
      "Sorting objects or votes into up to three categories on a chart lets us see counts clearly right away. After tallying each group, we can answer three helpful questions: how many belong in a single group, how many belong in all groups together, and how many more or fewer one group holds than another by comparing their counts side by side.",
    guided: {
      prompt:
        "A class fruit-snack chart shows 6 votes for apples, 4 votes for bananas, and 3 votes for pears. How many children voted in all?",
      choices: [
        "10 children in all",
        "13 children in all",
        "12 children in all",
      ],
      correct: 1,
      hint: "Join all three groups together: 6 plus 4 makes 10, then count 3 more.",
    },
    practice: {
      prompt:
        "A tally chart of pets at home shows 8 dogs, 5 cats, and 2 fish. How many more dogs than cats appear on the chart?",
      choices: [
        "3 more dogs than cats",
        "13 more dogs than cats",
        "6 more dogs than cats",
      ],
      correct: 0,
    },
    sort: {
      prompt:
        "Use this garden bug tally (7 ladybugs, 4 ants, 6 bees) to match each data question with its answer.",
      pairs: [
        ["How many bugs were counted in all?", "17 bugs"],
        ["How many fewer ants than ladybugs?", "3 fewer ants"],
        ["Which bug group has the highest count?", "Ladybugs"],
        ["How many ants and bees combined?", "10 bugs"],
      ],
    },
    check: {
      prompt:
        "On a rainy-day choice chart, 9 children picked blocks, 5 picked puzzles, and 4 picked painting. How many fewer children picked painting than blocks?",
      choices: [
        "13 fewer children",
        "4 fewer children",
        "5 fewer children",
      ],
      correct: 2,
    },
    reteach:
      "Snap one connecting-cube tower for each of the three groups on the chart so you can see and touch every count. To find the grand total, count all three towers together. To find how many more or fewer, stand two towers side by side on the desk and count only the extra cubes sticking up above the shorter tower.",
    transfer: {
      setting: "In the reading nook",
      prompt:
        "A classroom reading chart lists 5 animal books, 7 space books, and 3 train books read this week. How many more space books than train books did the class read?",
      choices: [
        "4 more space books",
        "10 more space books",
        "2 more space books",
      ],
      correct: 0,
    },
    show: {
      prompt:
        "Students sort craft buttons into three jars: 8 star buttons, 6 round buttons, and 5 heart buttons. Which statement accurately describes the button data?",
      choices: [
        "There are 14 buttons in all three jars combined",
        "There are 19 buttons in all, with 3 more stars than hearts",
        "There are 2 more round buttons than star buttons",
      ],
      correct: 1,
      rubric: {
        what: "organizing data into up to three categories and answering total and compare questions",
        notYet:
          "Counts a single group with prompting, yet adds two groups together when asked how many more or fewer.",
        partly:
          "Finds individual category counts and totals accurately, and answers compare questions when cube towers stand side by side.",
        yes: "Sorts data cleanly into up to three categories and independently answers count, total, how-many-more, and how-many-fewer questions.",
      },
    },
  },

  "ccss.math.1.nbt.a.1": {
    materials: "a 120 chart, linking-cube ten-sticks, and numeral cards through 120",
    teach:
      "You can begin counting forward from any number below 120 without going all the way back to 1! Start at 78 and keep moving: 79, 80, 81. Pay special attention when you cross 99 into the hundreds: right after 99 comes 100, then 101, 102, continuing steadily up to 120. Every numeral you read or write stands for an exact count of objects.",
    guided: {
      prompt:
        "Count forward by ones starting at 97 on the 120 chart: 97, 98, 99, ___, 101, 102. Which numeral fills the blank?",
      choices: [
        "The numeral 90",
        "The numeral 110",
        "The numeral 100",
      ],
      correct: 2,
      hint: "Look at the last square of the 90s row; one more after 99 completes ten full tens.",
    },
    practice: {
      prompt:
        "Keep counting forward four steps starting right after 108: 109, 110, 111, ___. Which numeral comes next?",
      choices: [
        "121",
        "112",
        "102",
      ],
      correct: 1,
    },
    sort: {
      prompt:
        "Match each forward-counting clue to its exact numeral on the 120 chart.",
      pairs: [
        ["One more than 89", "90"],
        ["One more than 109", "110"],
        ["One more than 118", "119"],
        ["One more than 100", "101"],
      ],
    },
    check: {
      prompt:
        "Tessa puts 10 ten-bundles together to make 100 straws, then lays 1 more ten-bundle and 4 loose straws beside them. Which numeral matches her whole set of straws?",
      choices: [
        "114 straws",
        "140 straws",
        "104 straws",
      ],
      correct: 0,
    },
    reteach:
      "Set a small counter right on your starting square on the 120 chart and glide it one box right with every number you say or sign. At the end of a decade row like 100 or 110, drop cleanly to the first box on the next line. Look closely at 101 through 109: the middle zero holds the empty tens spot so 104 stays distinct from 14 or 140.",
    transfer: {
      setting: "At the sticker station",
      prompt:
        "A class reward chart already holds 106 gold stars. Omar adds 5 more stars, counting forward one by one from 106. How many stars are on the chart now?",
      choices: [
        "101 gold stars",
        "111 gold stars",
        "115 gold stars",
      ],
      correct: 1,
    },
    show: {
      prompt:
        "Which list counts forward accurately by ones from 115 to 120?",
      choices: [
        "115, 116, 117, 119, 118, 120",
        "115, 116, 117, 118, 120, 119",
        "115, 116, 117, 118, 119, 120",
      ],
      correct: 2,
      rubric: {
        what: "counting forward from any number to 120 and matching numerals to counts",
        notYet:
          "Restarts counting from 1 or skips numbers when crossing from 99 into the 100s and 110s.",
        partly:
          "Counts forward from any number under 100 and crosses 100 to 120 while tracking along a 120 chart.",
        yes: "Counts forward smoothly from any starting number through 120 and reads, writes, and matches numerals to object counts.",
      },
    },
  },

  "ccss.math.1.nbt.b.2b": {
    materials: "base-ten rods and unit cubes, double ten frames, and teen numeral cards",
    teach:
      "Every teen number from 11 to 19 is composed of one full bundled ten plus one to nine extra loose ones! Look closely at the numeral 16. The digit 1 on the left does not represent a single loose cube — it stands for 1 full ten-rod holding ten cubes. The digit 6 on the right stands for 6 leftover ones. One ten and six extra ones make 16!",
    guided: {
      prompt:
        "Look at the numeral 14 sitting on a place-value mat. What does the digit 1 on the left represent?",
      choices: [
        "1 bundled ten made of 10 cubes",
        "1 single loose cube",
        "4 bundled tens",
      ],
      correct: 0,
      hint: "The left digit lives in the tens spot, where one whole rod stands for ten.",
    },
    practice: {
      prompt:
        "Jada places 1 ten-rod and 7 loose unit cubes on her mat without counting the ten-rod by ones. Which teen numeral did she build?",
      choices: [
        "71",
        "17",
        "18",
      ],
      correct: 1,
    },
    sort: {
      prompt:
        "Match each teen numeral to the base-ten description of one ten and leftover ones.",
      pairs: [
        ["12", "1 ten and 2 extra ones"],
        ["15", "1 ten and 5 extra ones"],
        ["18", "1 ten and 8 extra ones"],
        ["11", "1 ten and 1 extra one"],
      ],
    },
    check: {
      prompt:
        "Fill the top ten frame completely with 10 red counters, then lay 9 yellow counters on the bottom ten frame. Which numeral matches your counters?",
      choices: [
        "10",
        "91",
        "19",
      ],
      correct: 2,
    },
    reteach:
      "Snap 10 linking cubes into one sturdy ten-tower and place it on the left side of your mat. Tap that whole tower once and say 'ten' instead of recounting each cube. Now set 3 loose cubes on the right side and count on: 'eleven, twelve, thirteen.' One ten-tower plus 3 loose cubes writes the teen numeral 13.",
    transfer: {
      setting: "In the school garden",
      prompt:
        "A planting tray holds 1 full row of 10 sunflower seeds plus 6 extra seeds in the second row. How many sunflower seeds are in the tray?",
      choices: [
        "15 sunflower seeds",
        "16 sunflower seeds",
        "61 sunflower seeds",
      ],
      correct: 1,
    },
    show: {
      prompt:
        "How does the teen numeral 13 break apart into tens and ones?",
      choices: [
        "1 ten and 3 extra ones",
        "3 tens and 1 extra one",
        "13 tens and 0 ones",
      ],
      correct: 0,
      rubric: {
        what: "decomposing teen numbers 11 to 19 into one ten and extra ones",
        notYet:
          "Counts every cube from 1 or explains the 1 in a teen numeral as only one single cube.",
        partly:
          "Builds teen numerals with one ten-rod and loose cubes when shown a model, yet occasionally reverses the tens and ones digits.",
        yes: "Identifies the left digit of 11 to 19 as one bundled ten and builds or matches any teen numeral with one ten-rod and exact leftover ones.",
      },
    },
  },

  "ccss.math.1.nbt.b.2c": {
    materials: "base-ten ten-rods, bundles of ten craft sticks, and decade numeral cards 10 to 90",
    teach:
      "Decade numbers — 10, 20, 30, 40, 50, 60, 70, 80, and 90 — are built solely from whole tens with zero leftover ones! Lay 4 ten-rods on your desk and count by tens: 10, 20, 30, 40. In the numeral 40, the digit 4 tells you there are 4 whole tens, and the digit 0 tells you there are zero loose ones sitting beside them.",
    guided: {
      prompt:
        "You lay 6 ten-rods on your place-value mat and zero unit cubes. Skip-count by tens to find which numeral matches 6 tens and 0 ones.",
      choices: [
        "16",
        "60",
        "66",
      ],
      correct: 1,
      hint: "Record the count of ten-rods on the left and a zero for the empty ones place.",
    },
    practice: {
      prompt:
        "Look closely at the decade numeral 80. What does the 0 digit on the right tell you about a base-ten model of 80?",
      choices: [
        "There are 80 loose ones and no rods",
        "There are 8 loose ones next to the rods",
        "There are 0 loose ones left over",
      ],
      correct: 2,
    },
    sort: {
      prompt:
        "Match each whole-tens model to its matching decade numeral.",
      pairs: [
        ["3 ten-rods and 0 ones", "30"],
        ["5 ten-rods and 0 ones", "50"],
        ["7 ten-rods and 0 ones", "70"],
        ["9 ten-rods and 0 ones", "90"],
      ],
    },
    check: {
      prompt:
        "Mateo builds the number 40 using only rubber-banded bundles of 10 craft sticks. How many bundles of 10 sticks belong on his desk?",
      choices: [
        "4 bundles of ten",
        "40 bundles of ten",
        "14 bundles of ten",
      ],
      correct: 0,
    },
    reteach:
      "Wrap rubber bands around neat groups of 10 craft sticks so every bundle equals one whole ten. Hold up one bundle for 10, two bundles for 20, three bundles for 30, all the way up to nine bundles for 90. Because zero loose sticks sit outside the bands, the ones place stays empty and displays a 0.",
    transfer: {
      setting: "At the supply shelf",
      prompt:
        "Colored markers come in sealed boxes of 10 with no loose markers left over. Ms. Lin places 7 full boxes on the art shelf. How many markers are on the shelf?",
      choices: [
        "17 markers",
        "77 markers",
        "70 markers",
      ],
      correct: 2,
    },
    show: {
      prompt:
        "Which statement accurately describes the decade numeral 50?",
      choices: [
        "5 ones and 0 tens",
        "5 whole tens and 0 loose ones",
        "50 whole tens and 5 ones",
      ],
      correct: 1,
      rubric: {
        what: "representing decade numbers 10 to 90 as whole tens and zero ones",
        notYet:
          "Confuses the number of ten-rods with the total count (such as requesting 50 rods for 50) or misinterprets the zero digit.",
        partly:
          "Skip-counts ten-rods to name decade numbers accurately, and needs prompting to explain why 0 sits in the ones place.",
        yes: "Builds and names decade numbers 10 through 90 out of whole tens with zero loose ones and explains the meaning of both digits.",
      },
    },
  },

  "ccss.math.1.nbt.b.3": {
    materials: "base-ten rods and unit cubes, place-value mats, and symbol cards for >, =, and <",
    teach:
      "When comparing two two-digit numbers, check the TENS digit first because one ten-rod is always worth more than nine loose ones! Look at 42 and 39: 42 holds 4 tens while 39 holds only 3 tens, so 42 > 39. When both numbers share the exact same number of tens, like 54 and 58, compare the ONES next: 4 ones is less than 8 ones, so 54 < 58. When both places match, use =.",
    guided: {
      prompt:
        "Compare 52 and 49 using base-ten models. Notice 52 has 5 tens while 49 has 4 tens. Which comparison statement is true?",
      choices: [
        "52 < 49",
        "52 = 49",
        "52 > 49",
      ],
      correct: 2,
      hint: "Compare the tens digits first: 5 tens always beats 4 tens even though 9 is larger than 2.",
    },
    practice: {
      prompt:
        "Both 63 and 68 have 6 tens on the place-value mat. Compare their ones digits to pick the true statement.",
      choices: [
        "63 < 68",
        "63 > 68",
        "63 = 68",
      ],
      correct: 0,
    },
    sort: {
      prompt:
        "Match each pair of two-digit numbers to the symbol that makes the comparison true.",
      pairs: [
        ["74 ___ 47", "> (is greater than)"],
        ["28 ___ 31", "< (is less than)"],
        ["65 ___ 65", "= (is equal to)"],
        ["81 ___ 79", "> (is greater than)"],
      ],
    },
    check: {
      prompt:
        "Compare the two numbers 37 and 73. Why is 73 greater than 37?",
      choices: [
        "Because 73 has more loose ones than 37",
        "Because 73 has 7 tens while 37 has only 3 tens",
        "Because both numerals share the digits 3 and 7",
      ],
      correct: 1,
    },
    reteach:
      "Build both two-digit numbers side by side on a place-value mat using ten-rods and unit cubes. Look at the piles of ten-rods first — whichever side holds more ten-rods is greater immediately! Only if both sides have an equal tie in ten-rods do you move over and compare the loose unit cubes.",
    transfer: {
      setting: "At the sticker swap",
      prompt:
        "Cora collected 84 animal stickers and Luis collected 89 animal stickers. Which number sentence accurately compares their sticker totals?",
      choices: [
        "84 < 89",
        "84 > 89",
        "84 = 89",
      ],
      correct: 0,
    },
    show: {
      prompt:
        "Which symbol makes 91 ___ 89 true, and what place-value reason supports it?",
      choices: [
        "< because 1 one is less than 9 ones",
        "= because both numbers sit right near 90",
        "> because 9 tens is greater than 8 tens",
      ],
      correct: 2,
      rubric: {
        what: "comparing two-digit numbers by tens and ones using >, =, and <",
        notYet:
          "Compares numbers using only the ones digit or reverses the direction of > and <.",
        partly:
          "Identifies the greater two-digit number using base-ten models, yet checks a reference card to write > or <.",
        yes: "Compares two-digit numbers by tens first and then ones, selects >, =, or < accurately, and explains the comparison with place value.",
      },
    },
  },

  "ccss.math.1.nbt.c.5": {
    materials: "a hundred chart, base-ten ten-rods, and unit cubes",
    teach:
      "You can find 10 more or 10 less than any two-digit number right in your head without counting by ones! Picture 46 as 4 ten-rods and 6 loose cubes. Lay down 1 more ten-rod: now you have 5 tens and the same 6 ones, making 56! Take away 1 ten-rod from 46: now you have 3 tens and the same 6 ones, making 36! Only the tens digit changes by one while the ones digit stays steady.",
    guided: {
      prompt:
        "Start at 53 and picture placing one extra ten-rod while leaving the 3 loose ones untouched. What number is 10 more than 53?",
      choices: [
        "63",
        "54",
        "43",
      ],
      correct: 0,
      hint: "Move the tens digit up by 1 from 5 to 6 and keep the 3 in the ones spot.",
    },
    practice: {
      prompt:
        "Without counting by ones, what number is 10 less than 87?",
      choices: [
        "97",
        "86",
        "77",
      ],
      correct: 2,
    },
    sort: {
      prompt:
        "Match each mental 10-more or 10-less prompt to its exact number.",
      pairs: [
        ["10 more than 34", "44"],
        ["10 less than 62", "52"],
        ["10 more than 79", "89"],
        ["10 less than 25", "15"],
      ],
    },
    check: {
      prompt:
        "When you jump from 68 to 10 more to land on 78, what changed in the digits?",
      choices: [
        "Only the ones digit increased by 1",
        "Only the tens digit increased by 1 while the ones digit stayed 8",
        "Both the tens digit and the ones digit increased by 1",
      ],
      correct: 1,
    },
    reteach:
      "Rest one finger on 45 on a hundred chart. Instead of hopping ten tiny squares across, drop straight down one box to 55 for 10 more, or slide straight up one box to 35 for 10 less! Notice every single numeral in that column ends in 5 ones — only the tens digit steps up or down by 1.",
    transfer: {
      setting: "In the school library",
      prompt:
        "A rolling book cart holds 42 picture books. The librarian sets one fresh stack of 10 more picture books on the cart. How many picture books are on the cart now?",
      choices: [
        "32 picture books",
        "43 picture books",
        "52 picture books",
      ],
      correct: 2,
    },
    show: {
      prompt:
        "Start with the number 74. Which pair accurately lists 10 less than 74 and 10 more than 74?",
      choices: [
        "64 and 84",
        "73 and 75",
        "63 and 85",
      ],
      correct: 0,
      rubric: {
        what: "mentally finding 10 more and 10 less than any two-digit number",
        notYet:
          "Counts ten single steps by ones or adjusts the ones digit instead of the tens digit.",
        partly:
          "Finds 10 more and 10 less accurately using a hundred chart and is building fluency doing it mentally.",
        yes: "Names 10 more and 10 less than any two-digit number mentally and explains that only the tens digit shifts by one.",
      },
    },
  },

  "ccss.math.1.nbt.c.6": {
    materials: "base-ten ten-rods, a hundred chart, and dry-erase ten-stick mats",
    teach:
      "Subtracting one decade number from another works just like taking away whole bundles of ten! Look at 70 - 30. See 70 as 7 ten-rods and 30 as 3 ten-rods. Slide 3 ten-rods away from the 7 ten-rods, and 4 ten-rods remain — that is 40! Since 7 minus 3 equals 4, 7 tens minus 3 tens equals 4 tens, or 40.",
    guided: {
      prompt:
        "Place 6 ten-rods on your mat to show 60, then slide away 2 ten-rods to subtract 20. What is 60 - 20?",
      choices: [
        "30 (3 tens)",
        "40 (4 tens)",
        "80 (8 tens)",
      ],
      correct: 1,
      hint: "Think of 6 tens take away 2 tens, then name the value of the remaining ten-rods.",
    },
    practice: {
      prompt:
        "Use ten-rods or a hundred chart to find the difference for 90 - 40.",
      choices: [
        "50",
        "40",
        "60",
      ],
      correct: 0,
    },
    sort: {
      prompt:
        "Match each decade subtraction equation to its difference in whole tens.",
      pairs: [
        ["80 - 50", "30 (3 tens)"],
        ["70 - 20", "50 (5 tens)"],
        ["50 - 30", "20 (2 tens)"],
        ["90 - 10", "80 (8 tens)"],
      ],
    },
    check: {
      prompt:
        "How can you explain 80 - 60 using place value and whole tens?",
      choices: [
        "8 tens plus 6 tens makes 14 tens",
        "8 ones minus 6 ones leaves 2 ones",
        "8 tens minus 6 tens leaves 2 tens, or 20",
      ],
      correct: 2,
    },
    reteach:
      "Sketch tall straight lines on a dry-erase board to stand for ten-rods: draw 7 tall lines for 70. Cross out 4 lines to show taking away 40. Count the untouched lines by tens: 10, 20, 30! Removing whole tens lets you solve decade subtractions cleanly without counting forty individual ones.",
    transfer: {
      setting: "At the craft counter",
      prompt:
        "A supply bin holds 80 craft sticks wrapped in bundles of ten. Mr. Shaw hands out 30 sticks to a table group. How many craft sticks remain in the bin?",
      choices: [
        "50 craft sticks",
        "40 craft sticks",
        "60 craft sticks",
      ],
      correct: 0,
    },
    show: {
      prompt:
        "Solve 70 - 50 and choose the place-value explanation that matches.",
      choices: [
        "30, because 7 tens minus 4 tens leaves 3 tens",
        "20, because 7 tens minus 5 tens leaves 2 tens",
        "120, because 7 tens plus 5 tens makes 12 tens",
      ],
      correct: 1,
      rubric: {
        what: "subtracting multiples of ten within 10 to 90 using place value",
        notYet:
          "Counts back by ones or subtracts single digits and records 2 instead of 20.",
        partly:
          "Finds accurate differences with physical ten-rods, and needs prompting to describe the step as whole tens minus whole tens.",
        yes: "Subtracts multiples of 10 within 90 accurately with models or mental place value and explains the work in terms of whole tens.",
      },
    },
  },

  "ccss.math.1.oa.a.2": {
    materials: "three colors of counters, a double ten frame, and equation strips",
    teach:
      "Some addition stories join THREE groups together, with totals up to 20! Listen carefully to spot all three addends, like 4 red apples, 6 green apples, and 3 yellow apples. Write an equation with a symbol for the unknown total: 4 + 6 + 3 = ?. Then pick two friendly numbers to join first — 4 + 6 fills a ten, and 10 + 3 equals 13 apples!",
    guided: {
      prompt:
        "On a park pond, there are 7 white ducks, 3 brown ducks, and 5 baby ducklings. Which equation and total match the story?",
      choices: [
        "7 + 3 + 5 = 14 ducks",
        "7 + 5 = 12 ducks",
        "7 + 3 + 5 = 15 ducks",
      ],
      correct: 2,
      hint: "Join 7 and 3 first to make 10, then add the 5 baby ducklings.",
    },
    practice: {
      prompt:
        "In the art caddy, Rosa counts 6 blue crayons, 4 green crayons, and 8 orange crayons. How many crayons are in the caddy altogether?",
      choices: [
        "16 crayons altogether",
        "18 crayons altogether",
        "17 crayons altogether",
      ],
      correct: 1,
    },
    sort: {
      prompt:
        "Match each three-group story problem to the equation that solves it.",
      pairs: [
        ["2 dogs, 8 cats, and 4 rabbits at a shelter", "2 + 8 + 4 = 14"],
        ["5 red blocks, 5 blue blocks, and 6 yellow blocks", "5 + 5 + 6 = 16"],
        ["9 big shells, 1 tiny shell, and 7 pink shells", "9 + 1 + 7 = 17"],
        ["3 pears, 6 plums, and 3 peaches in a basket", "3 + 6 + 3 = 12"],
      ],
    },
    check: {
      prompt:
        "Eli puts 5 strawberries, 7 blueberries, and 5 raspberries into a snack cup. Which first pairing and final total are accurate?",
      choices: [
        "Join 5 + 5 = 10 first, then 10 + 7 = 17 berries",
        "Join 5 + 7 = 11 first, then 11 + 5 = 16 berries",
        "Join 5 + 5 = 10 first, then 10 + 7 = 15 berries",
      ],
      correct: 0,
    },
    reteach:
      "Lay out three separate counter piles, choosing a different color for each group in the story. Slide the two piles that make 10 (or an easy double) onto the top ten frame first. Place the third pile onto the bottom ten frame. Right away you see one full ten plus the extra ones!",
    transfer: {
      setting: "At the school picnic",
      prompt:
        "Three plates hold corn muffins on the picnic table: 8 muffins on the first plate, 2 muffins on the second plate, and 9 muffins on the third plate. How many muffins are on the table in all?",
      choices: [
        "18 corn muffins",
        "19 corn muffins",
        "20 corn muffins",
      ],
      correct: 1,
    },
    show: {
      prompt:
        "A classroom aquarium holds 4 goldfish, 6 guppies, and 6 tetras. What is the total number of fish swimming in the aquarium?",
      choices: [
        "14 fish in the tank",
        "15 fish in the tank",
        "16 fish in the tank",
      ],
      correct: 2,
      rubric: {
        what: "solving addition story problems with three addends within 20",
        notYet:
          "Adds only two of the three story numbers or loses track while counting three piles.",
        partly:
          "Models all three groups with counters and finds the accurate total by counting all from 1.",
        yes: "Represents three-addend stories with an equation, combines two helpful addends first, and finds the exact total within 20.",
      },
    },
  },

  "ccss.math.1.oa.b.3": {
    materials: "two-color counters, domino cards, and a double ten frame",
    teach:
      "Two friendly addition properties make math smoother! First, you can SWAP the order of two addends and keep the exact same total: 2 + 9 gives the same sum as 9 + 2, and starting from 9 saves steps! Second, when adding three numbers like 3 + 8 + 2, you can GROUP the two numbers that make 10 first: 8 + 2 = 10, then 10 + 3 = 13!",
    guided: {
      prompt:
        "A domino shows 3 dots on the left and 8 dots on the right. You spin the domino so 8 is on the left and 3 is on the right. Which statement is true?",
      choices: [
        "3 + 8 and 8 + 3 both equal 11",
        "8 + 3 is greater than 3 + 8",
        "3 + 8 equals 10 while 8 + 3 equals 11",
      ],
      correct: 0,
      hint: "Turning a domino around changes the order of the sides without adding or removing a single dot.",
    },
    practice: {
      prompt:
        "To solve 4 + 9 + 1 easily, which grouping makes a friendly ten first?",
      choices: [
        "Group 4 + 9 first because 4 is written on the left",
        "Group 9 + 1 first to make 10, then add 4 to reach 14",
        "Skip the 1 and add only 4 + 9",
      ],
      correct: 1,
    },
    sort: {
      prompt:
        "Match each addition expression to a helpful swapped or grouped way to find the same sum.",
      pairs: [
        ["2 + 11", "11 + 2 = 13"],
        ["7 + 6 + 3", "(7 + 3) + 6 = 16"],
        ["5 + 8 + 5", "(5 + 5) + 8 = 18"],
        ["1 + 14", "14 + 1 = 15"],
      ],
    },
    check: {
      prompt:
        "Knowing that 8 + 5 = 13 immediately tells you the sum of 5 + 8 without recounting. Why does that work?",
      choices: [
        "Because 5 and 8 are close together on the number line",
        "Because subtraction reverses every addition fact",
        "Because changing the order of addends keeps the sum unchanged",
      ],
      correct: 2,
    },
    reteach:
      "Lay 2 red cubes and 7 blue cubes on a tray and count 9 cubes altogether. Rotate the tray halfway around so the 7 blue cubes sit on the left and the 2 red cubes sit on the right. Did any cube disappear or hop onto the tray? No! The tray still holds 9 cubes, proving 2 + 7 = 7 + 2.",
    transfer: {
      setting: "In the game closet",
      prompt:
        "Mia rolls three number cubes and gets 6, 7, and 4. How can she group two numbers to make 10 first and find her total score?",
      choices: [
        "Group 6 + 7 = 10, then 10 + 4 = 14",
        "Group 6 + 4 = 10, then 10 + 7 = 17",
        "Group 7 + 4 = 10, then 10 + 6 = 16",
      ],
      correct: 1,
    },
    show: {
      prompt:
        "Look at 3 + 6 + 7. Which choice groups two addends accurately to find the sum?",
      choices: [
        "(3 + 7) + 6 = 16",
        "(3 + 6) + 7 = 15",
        "(6 + 7) + 3 = 17",
      ],
      correct: 0,
      rubric: {
        what: "swapping and grouping addends to make addition strategies easier",
        notYet:
          "Adds strictly left to right and recounts from 1 even immediately after solving the reversed fact.",
        partly:
          "Swaps two addends to start from the larger number, and spots make-ten groupings among three addends with a cue.",
        yes: "Uses swapping and grouping strategies flexibly to make ten or friendly sums and explains why the total stays identical.",
      },
    },
  },

  "ccss.math.1.oa.b.4": {
    materials: "two-color counters, a hiding cup, and part-part-whole mats",
    teach:
      "Every subtraction problem can be flipped into a missing-addend addition question! When you see 10 - 8, ask yourself, '8 plus what number makes 10?' Lay 8 counters on a ten frame and look at the 2 empty boxes: 8 + 2 = 10, which proves 10 - 8 = 2! Turning subtraction into think-addition helps you use facts you already know.",
    guided: {
      prompt:
        "To solve 12 - 9, rewrite it as a missing-addend equation: 9 + ___ = 12. Which choice solves both equations?",
      choices: [
        "2, because 9 + 2 = 11",
        "3, because 9 + 3 = 12",
        "4, because 9 + 4 = 13",
      ],
      correct: 1,
      hint: "Start at 9 counters and count how many more counters bring the total up to 12.",
    },
    practice: {
      prompt:
        "Which missing-addend question helps you solve 14 - 8?",
      choices: [
        "14 plus 8 makes what number?",
        "8 plus 14 makes what number?",
        "8 plus what number makes 14?",
      ],
      correct: 2,
    },
    sort: {
      prompt:
        "Match each subtraction problem to the missing-addend addition fact that solves it.",
      pairs: [
        ["11 - 7 = ?", "7 + 4 = 11"],
        ["15 - 9 = ?", "9 + 6 = 15"],
        ["13 - 8 = ?", "8 + 5 = 13"],
        ["16 - 7 = ?", "7 + 9 = 16"],
      ],
    },
    check: {
      prompt:
        "You have 13 cubes in all, with 6 cubes visible outside a cup and the rest hidden under the cup. Use 6 + ? = 13 to find 13 - 6.",
      choices: [
        "7 hidden cubes",
        "6 hidden cubes",
        "8 hidden cubes",
      ],
      correct: 0,
    },
    reteach:
      "Draw a part-part-whole box with the total 11 across the top and the known part 8 in the bottom-left box. Ask: 'How many more counters fill the bottom-right box to reach 11?' Drop counters in as you count up from 8: 9, 10, 11 — three counters! That shows 8 + 3 = 11 and 11 - 8 = 3.",
    transfer: {
      setting: "At the bead tray",
      prompt:
        "A bracelet needs 15 beads altogether, and Hana has already threaded 9 beads. She thinks, '9 plus how many more beads makes 15?' How many more beads does Hana need?",
      choices: [
        "5 more beads",
        "7 more beads",
        "6 more beads",
      ],
      correct: 2,
    },
    show: {
      prompt:
        "Which addition fact solves 17 - 9, and what is the difference?",
      choices: [
        "9 + 7 = 16, so 17 - 9 = 7",
        "9 + 8 = 17, so 17 - 9 = 8",
        "9 + 9 = 18, so 17 - 9 = 9",
      ],
      correct: 1,
      rubric: {
        what: "solving subtraction problems by finding the missing addend",
        notYet:
          "Combines the two shown numbers (such as adding 17 + 9) rather than finding what adds to the known part.",
        partly:
          "Finds the missing part with counters on a mat, yet needs prompting to connect it to the matching addition equation.",
        yes: "Restates subtraction as an unknown-addend problem and applies the related addition fact to determine the difference.",
      },
    },
  },

  "ccss.math.1.oa.c.5": {
    materials: "a 0-to-20 number path, small frog counters, and linking cubes",
    teach:
      "Counting connects directly to adding and subtracting small numbers! To add 1, 2, or 3, start at the larger addend and COUNT ON — never restart at 1! For 9 + 3, park your frog on 9 and take 3 hops forward: 10, 11, 12. To subtract 1, 2, or 3, like 14 - 2, park your frog on 14 and COUNT BACK 2 hops: 13, 12!",
    guided: {
      prompt:
        "Set your frog counter on 11 to solve 11 + 3. Hop forward three spaces on the number path: 12, 13, 14. Where does your frog land?",
      choices: [
        "On square 13",
        "On square 15",
        "On square 14",
      ],
      correct: 2,
      hint: "Say 11 while sitting still, then count three forward hops starting with 12.",
    },
    practice: {
      prompt:
        "Park your frog on 16 and count back 3 hops to solve 16 - 3. Where do you land?",
      choices: [
        "13 after hopping 15, 14, 13",
        "14 after hopping 16, 15, 14",
        "12 after hopping 15, 14, 13, 12",
      ],
      correct: 0,
    },
    sort: {
      prompt:
        "Match each addition or subtraction problem to its exact counting-on or counting-back steps.",
      pairs: [
        ["8 + 2", "Start at 8; count 9, 10"],
        ["15 - 2", "Start at 15; count 14, 13"],
        ["12 + 3", "Start at 12; count 13, 14, 15"],
        ["10 - 3", "Start at 10; count 9, 8, 7"],
      ],
    },
    check: {
      prompt:
        "To solve 2 + 13 by counting on, which starting strategy takes the fewest steps?",
      choices: [
        "Start at 2 and count on 13 hops",
        "Start at 13 and count on 2 hops: 14, 15",
        "Start at 1 and count all 15 squares",
      ],
      correct: 1,
    },
    reteach:
      "Watch out for the sneaky starting-square slip: when your frog sits on 8 to add 2, do NOT count '8' as hop number one! Tap 8 softly to begin, then make hop one onto '9' and hop two onto '10.' Use the exact same habit counting back: sit on 12, then hop back to '11' and '10' for 12 - 2 = 10.",
    transfer: {
      setting: "On the hopscotch court",
      prompt:
        "Diego stands on chalk square 17 and takes 2 hops backward along the numbered path. Which square is Diego standing on now?",
      choices: [
        "Chalk square 15",
        "Chalk square 16",
        "Chalk square 19",
      ],
      correct: 0,
    },
    show: {
      prompt:
        "Mila solves 14 + 2 by counting on from 14, and then solves 18 - 3 by counting back from 18. Which pair shows both of her accurate answers?",
      choices: [
        "15 and 16",
        "17 and 14",
        "16 and 15",
      ],
      correct: 2,
      rubric: {
        what: "counting on to add and counting back to subtract 1, 2, or 3",
        notYet:
          "Counts the starting square as the first hop (landing on 15 for 14 + 2) or recounts every object from 1.",
        partly:
          "Counts on reliably to add 1, 2, or 3, yet slips by one when counting backward to subtract.",
        yes: "Counts on from the larger addend to add and counts back accurately to subtract 1, 2, or 3 using counters, fingers, or a number path.",
      },
    },
  },

  "ccss.math.1.oa.c.6": {
    materials: "double ten frames, two-color counters, and fact-family triangle cards",
    teach:
      "Smart strategies let you add and subtract smoothly within 20 at your own comfortable pace! Try MAKING TEN: for 8 + 6, break 6 into 2 and 4 so 8 + 2 fills one full ten frame, and 10 + 4 = 14! Try NEAR DOUBLES: since 6 + 6 = 12, 6 + 7 is just one more, making 13! And use related facts you know within 10 to solve subtraction down through ten.",
    guided: {
      prompt:
        "Use a make-a-ten strategy on a double ten frame to solve 9 + 5. Move 1 counter from the 5 up to fill the 9 to 10. What sum do you see?",
      choices: [
        "10 + 4 = 14",
        "10 + 5 = 15",
        "10 + 3 = 13",
      ],
      correct: 0,
      hint: "After moving 1 of the 5 counters to complete the top ten frame, count the leftover counters below.",
    },
    practice: {
      prompt:
        "You already know the double fact 7 + 7 = 14. How does that known fact help you find 7 + 8?",
      choices: [
        "7 + 8 is 1 less than 14, giving 13",
        "7 + 8 is 2 more than 14, giving 16",
        "7 + 8 is 1 more than 14, giving 15",
      ],
      correct: 2,
    },
    sort: {
      prompt:
        "Match each addition or subtraction problem within 20 to a strategy that solves it cleanly.",
      pairs: [
        ["8 + 5", "Make ten: 8 + 2 + 3 = 13"],
        ["6 + 7", "Near double: 6 + 6 + 1 = 13"],
        ["14 - 6", "Drop to ten: 14 - 4 - 2 = 8"],
        ["9 - 4", "Related fact within 10: 5 + 4 = 9, so 5"],
      ],
    },
    check: {
      prompt:
        "To solve 15 - 7, first take away 5 to land cleanly on 10, and then take away 2 more. What is 15 - 7?",
      choices: [
        "9 (10 minus 1)",
        "8 (10 minus 2)",
        "7 (10 minus 3)",
      ],
      correct: 1,
    },
    reteach:
      "Put 8 red counters on the top ten frame and 7 yellow counters on the bottom ten frame. Spot the 2 open spaces on the top frame and slide 2 yellow counters up to snap the ten frame completely full! Now you see 10 on top and 5 on the bottom — 10 + 5 = 15. Making a ten turns tricky sums into effortless ten-plus facts.",
    transfer: {
      setting: "At the classroom farm stand",
      prompt:
        "A play market basket holds 8 red peppers and 4 green peppers. Use a make-a-ten strategy to find the total number of peppers.",
      choices: [
        "11 peppers (8 + 2 + 1)",
        "13 peppers (8 + 2 + 3)",
        "12 peppers (8 + 2 + 2)",
      ],
      correct: 2,
    },
    show: {
      prompt:
        "Which choice shows accurate make-ten and drop-to-ten strategy steps for 8 + 6 and 13 - 5?",
      choices: [
        "8 + 6 = 10 + 4 = 14, and 13 - 5 = 10 - 2 = 8",
        "8 + 6 = 10 + 6 = 16, and 13 - 5 = 10 - 3 = 7",
        "8 + 6 = 10 + 3 = 13, and 13 - 5 = 10 - 1 = 9",
      ],
      correct: 0,
      rubric: {
        what: "adding and subtracting within 20 using make-ten, near-doubles, and related facts",
        notYet:
          "Counts all objects from 1 or loses track of the remaining part after splitting an addend to make ten.",
        partly:
          "Applies make-ten and near-doubles accurately on ten frames and uses a model when subtracting down through ten.",
        yes: "Uses make-ten, near-doubles, and related facts accurately within 20 at a steady self-directed pace and explains each step.",
      },
    },
  },

  "ccss.math.1.oa.d.7": {
    materials: "a pan balance scale, connecting cubes, and true/false equation cards",
    teach:
      "The equal sign (=) works just like a balance scale — it means 'is the exact same amount as,' NOT simply 'here comes the answer.' Test 5 + 2 = 3 + 4: the left side holds 7 cubes and the right side also holds 7 cubes, so the scale balances and the equation is TRUE! Equations like 6 = 6 and 7 = 9 - 2 are true as well whenever both sides equal the same amount.",
    guided: {
      prompt:
        "Test the equation 7 = 9 - 2 on a balance scale with cubes. Put 7 cubes on the left and build 9 - 2 on the right. Is this equation true or false?",
      choices: [
        "False, because the single number sits on the left",
        "True, because both sides equal 7",
        "False, because 9 minus 2 equals 6",
      ],
      correct: 1,
      hint: "Compute each side separately first, then check whether both pans hold the same count.",
    },
    practice: {
      prompt:
        "Which of these addition equations is TRUE because both sides share the exact same value?",
      choices: [
        "4 + 5 = 6 + 3",
        "4 + 5 = 6 + 2",
        "4 + 5 = 7 + 3",
      ],
      correct: 0,
    },
    sort: {
      prompt:
        "Sort each equation card into True (both sides balance) or False (the sides do not balance).",
      pairs: [
        ["8 = 8", "True equation"],
        ["5 + 3 = 4 + 4", "True equation"],
        ["10 - 4 = 5 + 2", "False equation"],
        ["9 = 12 - 4", "False equation"],
      ],
    },
    check: {
      prompt:
        "Why is the equation 6 + 3 = 8 + 2 FALSE?",
      choices: [
        "Because an equation may only contain one plus sign",
        "Because 6 + 3 equals 10 while 8 + 2 equals 9",
        "Because the left side equals 9 while the right side equals 10",
      ],
      correct: 2,
    },
    reteach:
      "Lay a pencil straight across the equal sign to divide an equation into a Left Side and a Right Side. Build the Left Side in red cubes and count the height. Build the Right Side in blue cubes and count the height. Whenever both cube towers match in height, the equation is true — no matter where the plus or minus sign appears!",
    transfer: {
      setting: "At the sticker balance game",
      prompt:
        "Leo has 3 silver stars and 5 gold stars. Nora starts with 10 stars and gives 2 away. Which true equation shows that Leo and Nora have the exact same number of stars?",
      choices: [
        "3 + 5 = 10 - 2",
        "3 + 5 = 10 + 2",
        "3 + 5 = 9 - 2",
      ],
      correct: 0,
    },
    show: {
      prompt:
        "Check both sides of each card carefully. Which equation is FALSE?",
      choices: [
        "11 = 6 + 5",
        "7 + 2 = 4 + 6",
        "10 - 3 = 2 + 5",
      ],
      correct: 1,
      rubric: {
        what: "explaining the meaning of the equal sign and sorting equations as true or false",
        notYet:
          "Rejects true equations such as 7 = 9 - 2 or 4 + 5 = 6 + 3 simply because an operation appears on the right or on both sides.",
        partly:
          "Evaluates standard equations accurately and verifies two-operation equations when cued to compute both sides.",
        yes: "Explains that = means equal value on both sides and classifies addition and subtraction equations in any arrangement as true or false.",
      },
    },
  },

  "ccss.math.1.oa.d.8": {
    materials: "part-part-whole mats, linking cubes, and mystery-box equation cards",
    teach:
      "A mystery number can hide in ANY spot of an addition or subtraction equation — at the beginning, in the middle, or at the end! For 8 + ? = 13, ask '8 plus what makes 13?' and find 5. For ? - 4 = 6, notice the big starting whole is missing: join the two parts 4 and 6 back together to find 10, then test 10 - 4 = 6 to confirm!",
    guided: {
      prompt:
        "Find the mystery whole number that makes the equation 7 + ? = 15 true.",
      choices: [
        "The number 7",
        "The number 9",
        "The number 8",
      ],
      correct: 2,
      hint: "Start at 7 on a double ten frame and count how many more counters fill up to 15.",
    },
    practice: {
      prompt:
        "Find the starting whole number that makes ? - 4 = 9 true. Remember that after taking 4 away, 9 still remain!",
      choices: [
        "5 makes 5 - 4 = 9",
        "13 makes 13 - 4 = 9",
        "12 makes 12 - 4 = 9",
      ],
      correct: 1,
    },
    sort: {
      prompt:
        "Match each mystery-box equation to the missing whole number that makes it true.",
      pairs: [
        ["6 + ? = 11", "Missing number is 5"],
        ["14 - ? = 8", "Missing number is 6"],
        ["? + 7 = 16", "Missing number is 9"],
        ["? - 5 = 7", "Missing number is 12"],
      ],
    },
    check: {
      prompt:
        "Which missing number makes the equation 12 = ? + 5 true?",
      choices: [
        "7, because 7 + 5 = 12",
        "17, because 12 + 5 = 17",
        "6, because 6 + 5 = 11",
      ],
      correct: 0,
    },
    reteach:
      "Sketch a three-circle number bond showing one big Whole circle connected to two smaller Part circles. In addition, the two Parts join to make the Whole. In subtraction, the VERY FIRST number before the minus sign is always the big Whole! Check whether you are solving for a missing Part or the missing Whole, then plug your number back into the equation to test it.",
    transfer: {
      setting: "At the pencil box",
      prompt:
        "Owen had some sharpened pencils in his case. After lending 3 pencils to classmates, 8 pencils remained (? - 3 = 8). How many pencils were in the case before he lent any?",
      choices: [
        "5 pencils at the start",
        "11 pencils at the start",
        "10 pencils at the start",
      ],
      correct: 1,
    },
    show: {
      prompt:
        "Which mystery number makes the subtraction equation 16 - ? = 9 true?",
      choices: [
        "8, because 16 - 8 = 8",
        "6, because 16 - 6 = 10",
        "7, because 16 - 7 = 9",
      ],
      correct: 2,
      rubric: {
        what: "finding the missing whole number in any position of an addition or subtraction equation",
        notYet:
          "Always adds or always subtracts the two given numbers without noticing where the unknown sits.",
        partly:
          "Finds unknown results and middle addends reliably, and uses a number bond to solve unknown-start subtraction.",
        yes: "Determines the missing whole number in any position of an addition or subtraction equation and checks that both sides balance.",
      },
    },
  },

  // =========================================================================
  // GRADE 2 (23 skills)
  // =========================================================================

  "ccss.math.2.g.a.2": {
    materials: "square color tiles, grid-paper rectangles, and a dry-erase marker",
    teach:
      "You can cover any rectangle neatly with same-size square tiles arranged in straight rows going across and straight columns going up and down, leaving zero gaps and zero overlaps. Once the rectangle is covered, count how many squares sit in one row and add that number once for each row! A rectangle with 3 rows and 4 squares in each row holds 4 + 4 + 4 = 12 squares in all.",
    guided: {
      prompt:
        "Cover a paper rectangle with 2 equal rows of same-size square tiles, placing 5 tiles in each row with zero gaps. How many squares cover the rectangle?",
      choices: [
        "10 squares (5 + 5)",
        "7 squares (5 + 2)",
        "12 squares (6 + 6)",
      ],
      correct: 0,
      hint: "Add the 5 squares in the top row and the 5 squares in the bottom row.",
    },
    practice: {
      prompt:
        "A rectangle is partitioned into 4 equal rows with 3 same-size squares in every row. How many squares fill the whole rectangle?",
      choices: [
        "7 squares in all",
        "12 squares in all",
        "16 squares in all",
      ],
      correct: 1,
    },
    sort: {
      prompt:
        "Match each tiled rectangle description to its exact total count of same-size squares.",
      pairs: [
        ["3 rows with 3 squares in each row", "9 squares"],
        ["3 rows with 5 squares in each row", "15 squares"],
        ["4 rows with 4 squares in each row", "16 squares"],
        ["2 rows with 6 squares in each row", "12 squares"],
      ],
    },
    check: {
      prompt:
        "Nora draws lines across a rectangle to create 3 equal rows, then draws lines down to create 6 columns of same-size squares. Which sum finds the total?",
      choices: [
        "3 + 6 = 9 squares",
        "6 + 6 = 12 squares",
        "6 + 6 + 6 = 18 squares",
      ],
      correct: 2,
    },
    reteach:
      "Line up plastic square tiles tightly along the top edge of a paper rectangle until they touch the right edge — that completes row one. Build row two directly underneath with tiles touching cleanly against row one and zero open spaces. Slide one finger across each row as you add the row totals together to count every square.",
    transfer: {
      setting: "In the art studio",
      prompt:
        "Theo glues square mosaic tiles onto a rectangular bookmark frame. The frame holds 5 neat rows with 2 same-size tiles in each row and no gaps. How many tiles cover the frame?",
      choices: [
        "7 mosaic tiles",
        "10 mosaic tiles",
        "12 mosaic tiles",
      ],
      correct: 1,
    },
    show: {
      prompt:
        "A rectangular pan of cornbread is sliced into 4 equal rows with 5 same-size square pieces in each row. How many square pieces fill the pan?",
      choices: [
        "20 square pieces",
        "9 square pieces",
        "15 square pieces",
      ],
      correct: 0,
      rubric: {
        what: "partitioning a rectangle into rows and columns of same-size squares and counting the total",
        notYet:
          "Leaves gaps between tiles or adds the row count plus the column count instead of finding all squares.",
        partly:
          "Covers the rectangle cleanly with same-size tiles and counts each tile one by one to find the total.",
        yes: "Partitions rectangles into equal rows and columns of same-size squares with no gaps and finds the total accurately by counting or adding rows.",
      },
    },
  },

  "ccss.math.2.g.a.3": {
    materials: "geoboards with rubber bands, paper circles, and matching rectangular paper strips",
    teach:
      "You can partition circles and rectangles into TWO equal shares (halves), THREE equal shares (thirds), or FOUR equal shares (fourths). One whole equals two halves, three thirds, or four fourths. Here is an exciting discovery: equal shares of identical wholes do NOT have to share the exact same shape! One rectangle cut into four long strips and a matching rectangle cut into four smaller rectangles both show equal fourths.",
    guided: {
      prompt:
        "You fold a rectangular paper banner neatly into 3 equal panels that match edge to edge. What is the name for one of those panels?",
      choices: [
        "One fourth of the banner",
        "One third of the banner",
        "One half of the banner",
      ],
      correct: 1,
      hint: "When one whole shape is shared into three equal parts, each part is called a third.",
    },
    practice: {
      prompt:
        "Two identical square waffles are sliced differently. Waffle A is cut vertically into 2 equal rectangles, while Waffle B is cut diagonally into 2 equal triangles. How do one half of Waffle A and one half of Waffle B compare?",
      choices: [
        "The triangle share contains more waffle",
        "The rectangle share contains more waffle",
        "Both shares are equal halves of identical wholes",
      ],
      correct: 2,
    },
    sort: {
      prompt:
        "Match each partitioned shape description to the equal-share phrase that describes the whole.",
      pairs: [
        ["A circle divided into 2 matching halves", "Two halves make the whole"],
        ["A rectangle divided into 3 matching strips", "Three thirds make the whole"],
        ["A square divided into 4 matching triangles", "Four fourths make the whole"],
        ["A pie sliced into 1 huge wedge and 2 tiny slivers", "Not equal thirds"],
      ],
    },
    check: {
      prompt:
        "One rectangle is cut into 4 equal long horizontal strips, and an identical rectangle is cut by a plus sign into 4 smaller rectangles. Why is 1 piece from each rectangle an equal share?",
      choices: [
        "Each piece is one fourth of an identical whole even though the shapes differ",
        "Both pieces have identical outer edges on all four sides",
        "Four horizontal strips always hold more area than four small rectangles",
      ],
      correct: 0,
    },
    reteach:
      "Set two identical index cards side by side. Fold the first card lengthwise twice to make four long skinny fourths. Fold the second card once top-to-bottom and once side-to-side to make four chunky fourths. Cut out one skinny fourth, snip it in half, and lay both halves right onto one chunky fourth — they cover the exact same amount of paper!",
    transfer: {
      setting: "At the classroom bakery",
      prompt:
        "Three friends slice a rectangular banana bread loaf into equal thirds so every friend gets a fair slice. Together, what fraction words name the entire loaf?",
      choices: [
        "Two thirds of the loaf",
        "Four thirds of the loaf",
        "Three thirds, or one whole loaf",
      ],
      correct: 2,
    },
    show: {
      prompt:
        "Which statement accurately describes equal shares of a circle or rectangle?",
      choices: [
        "Two fourths cover one whole circle completely",
        "Three thirds cover one whole rectangle completely",
        "Three halves cover one whole square completely",
      ],
      correct: 1,
      rubric: {
        what: "partitioning shapes into halves, thirds, and fourths and recognizing differently shaped equal shares",
        notYet:
          "Names any shape with three sections thirds even when sections are unequal, or insists equal shares must look identical.",
        partly:
          "Partitions circles and rectangles into halves, thirds, and fourths accurately, and confirms differently shaped fourths by paper folding.",
        yes: "Partitions shapes into halves, thirds, and fourths, names the whole using equal shares, and explains why equal shares of identical wholes can differ in shape.",
      },
    },
  },

  "ccss.math.2.md.a.2": {
    materials: "dual-scale inch and centimeter rulers, yardsticks, and ribbons",
    teach:
      "When you measure the exact same object with two different length units, such as centimeters and inches, you get two different counts! Because 1 centimeter is much smaller than 1 inch, it takes MORE centimeters than inches to span the same pencil. Remember this dependable pattern: the smaller the unit you measure with, the larger the number of units you need!",
    guided: {
      prompt:
        "Mara measures her spiral notebook twice and gets 25 centimeters and 10 inches. Why is the centimeter count larger than the inch count?",
      choices: [
        "The notebook grew longer between measurements",
        "One centimeter is longer than one inch",
        "One centimeter is smaller than one inch, so more centimeters fit",
      ],
      correct: 2,
      hint: "Look closely at 1 centimeter and 1 inch on a ruler to see which unit takes more copies along the same edge.",
    },
    practice: {
      prompt:
        "Devon measures the classroom reading rug in feet and then in yards (3 feet make 1 yard). Which comparison between his two measurements will be true?",
      choices: [
        "The count in feet will be larger than the count in yards",
        "The count in yards will be larger than the count in feet",
        "Both counts will be the exact same number",
      ],
      correct: 0,
    },
    sort: {
      prompt:
        "Match each pair of measurements for one single object to the unit-size explanation.",
      pairs: [
        ["Ribbon: 30 centimeters and 12 inches", "Centimeters are smaller, so more fit"],
        ["Bench: 6 feet and 2 yards", "Yards are larger, so fewer fit"],
        ["Desk width: 2 feet and 24 inches", "Inches are smaller, so more fit"],
        ["Pathway: 3 meters and 300 centimeters", "Meters are larger, so fewer fit"],
      ],
    },
    check: {
      prompt:
        "A paint bottle measures 15 centimeters tall and 6 inches tall. If you measure a paintbrush that is 20 centimeters long in inches instead, what should you expect?",
      choices: [
        "More than 20 inches",
        "Fewer than 20 inches",
        "Exactly 20 inches",
      ],
      correct: 1,
    },
    reteach:
      "Hold one 1-inch tile right beside one 1-centimeter cube on your palm. See how small the centimeter cube is — about two and a half centimeter cubes fit across a single inch tile! Now line up inch tiles along a marker, then replace them with centimeter cubes. The marker never changed length; smaller stepping units simply take more steps to cross it.",
    transfer: {
      setting: "On the science porch",
      prompt:
        "Two partners measure the exact same sunflower stalk. Eli writes 36 inches, and Nina writes 3 feet. Which partner measured using the smaller unit?",
      choices: [
        "Eli, because inches are smaller than feet",
        "Nina, because feet are smaller than inches",
        "Neither partner, because 36 inches and 3 feet cannot match",
      ],
      correct: 0,
    },
    show: {
      prompt:
        "A wooden train track measures 2 meters and also 200 centimeters. Why are those two measurements such different numbers for the same track?",
      choices: [
        "Meters are tiny units compared to centimeters",
        "One student only measured partway down the track",
        "Centimeters are much smaller than meters, so many more fit along the track",
      ],
      correct: 2,
      rubric: {
        what: "measuring an object in two units and explaining how unit size changes the measurement",
        notYet:
          "Predicts that a larger unit yields a larger count or thinks the object changed size between measurements.",
        partly:
          "Measures accurately in both units and names the smaller unit when holding both tools side by side.",
        yes: "Measures the same object in two length units and clearly explains using measurement evidence that the smaller unit gives the greater count.",
      },
    },
  },

  "ccss.math.2.md.a.3": {
    materials: "inch and centimeter rulers, yardsticks, metersticks, and everyday classroom objects",
    teach:
      "Before measuring with a ruler, smart thinkers make a sensible ESTIMATE using familiar benchmarks! About 1 centimeter is the width of your pinky fingernail. About 1 inch is the length of a small paper clip. About 1 foot is the length of a standard school ruler. About 1 meter is the width of a classroom doorway! Picture lining up the right benchmark, make your estimate, and then check with a real ruler.",
    guided: {
      prompt:
        "Picture a small paper clip (about 1 inch) and a school ruler (1 foot). What is the most sensible estimate for the length of a brand-new crayon?",
      choices: [
        "About 4 inches",
        "About 4 feet",
        "About 4 meters",
      ],
      correct: 0,
      hint: "A crayon is much shorter than a 1-foot ruler and spans about four paper clips laid end to end.",
    },
    practice: {
      prompt:
        "Think of a classroom doorway width as about 1 meter. Which estimate makes the most sense for the height of a classroom door?",
      choices: [
        "About 2 centimeters",
        "About 2 inches",
        "About 2 meters",
      ],
      correct: 2,
    },
    sort: {
      prompt:
        "Match each familiar everyday length to its most reasonable standard-unit estimate.",
      pairs: [
        ["Width of a pinky fingernail", "About 1 centimeter"],
        ["Length of an unsharpened pencil", "About 7 inches"],
        ["Height of a student desk", "About 2 feet"],
        ["Length of a school hallway rug", "About 3 meters"],
      ],
    },
    check: {
      prompt:
        "Kai estimates his glue stick is about 8 centimeters long, then measures it with a centimeter ruler and reads 9 centimeters. What does his check tell him?",
      choices: [
        "His estimate was far away and needs meters instead",
        "His estimate was very close — just 1 centimeter off",
        "He should switch from centimeters to feet to measure glue sticks",
      ],
      correct: 1,
    },
    reteach:
      "Keep four real benchmarks handy in your mind: pinky nail equals 1 centimeter, small paper clip equals 1 inch, full ruler equals 1 foot, and wide doorway equals 1 meter. Look at an object, imagine laying copies of the best benchmark from edge to edge, state your estimate, and then measure with the real tool to see how close you came!",
    transfer: {
      setting: "In the school courtyard",
      prompt:
        "You want to estimate the length of a wooden park bench big enough for three children before pulling out a measuring tape. Which estimate is sensible?",
      choices: [
        "About 5 centimeters",
        "About 5 inches",
        "About 5 feet",
      ],
      correct: 2,
    },
    show: {
      prompt:
        "Which length estimate makes the most sense for a standard classroom spiral notebook?",
      choices: [
        "About 1 foot (around 11 inches)",
        "About 11 centimeters",
        "About 11 feet",
      ],
      correct: 0,
      rubric: {
        what: "estimating lengths in inches, feet, centimeters, and meters using benchmarks",
        notYet:
          "Selects impractical units (such as 4 meters for a crayon) without connecting to physical benchmarks.",
        partly:
          "Estimates inches and feet sensibly using a ruler benchmark, and checks a reference chart for centimeters and meters.",
        yes: "Gives reasonable length estimates in inches, feet, centimeters, and meters using benchmarks and reflects on closeness after measuring.",
      },
    },
  },

  "ccss.math.2.md.a.4": {
    materials: "centimeter rulers, inch rulers, paper strips, and everyday classroom supplies",
    teach:
      "To find out exactly how much longer one object is than another, measure BOTH objects in the exact same standard unit, such as centimeters or inches. Line up the zero mark on your ruler with the starting edge of each object. Then find the difference between the two measurements and state the full comparison — naming WHICH object is longer and BY HOW MANY units!",
    guided: {
      prompt:
        "A blue ribbon measures 14 centimeters and a red ribbon measures 9 centimeters. How much longer is the blue ribbon than the red ribbon?",
      choices: [
        "23 centimeters longer",
        "5 centimeters longer",
        "4 centimeters longer",
      ],
      correct: 1,
      hint: "Find the difference between 14 centimeters and 9 centimeters by subtracting or counting up from 9 to 14.",
    },
    practice: {
      prompt:
        "A paintbrush measures 11 inches and a dry-erase marker measures 6 inches. Which sentence states the full, accurate comparison?",
      choices: [
        "The paintbrush is 5 inches longer than the marker",
        "The marker is 5 inches longer than the paintbrush",
        "The paintbrush is 17 inches longer than the marker",
      ],
      correct: 0,
    },
    sort: {
      prompt:
        "Match each pair of measured objects to the accurate length difference.",
      pairs: [
        ["Pencil: 18 cm; Eraser: 5 cm", "Pencil is 13 cm longer"],
        ["Jump rope: 9 feet; Scarf: 4 feet", "Jump rope is 5 feet longer"],
        ["Book: 12 inches; Card: 4 inches", "Book is 8 inches longer"],
        ["Twig: 22 cm; Leaf: 15 cm", "Twig is 7 cm longer"],
      ],
    },
    check: {
      prompt:
        "A toy truck measures 17 centimeters long and a toy car measures 11 centimeters long. How many centimeters shorter is the toy car than the toy truck?",
      choices: [
        "28 centimeters shorter",
        "5 centimeters shorter",
        "6 centimeters shorter",
      ],
      correct: 2,
    },
    reteach:
      "Lay both paper strips side by side against the zero mark of a centimeter ruler so their starting ends align evenly. Find the mark where the shorter strip stops (say 8 cm) and count the centimeter spaces forward to where the longer strip stops (say 15 cm): 9, 10, 11, 12, 13, 14, 15 — that is 7 centimeters! The overhanging section is the exact difference.",
    transfer: {
      setting: "At the garden measuring post",
      prompt:
        "Sofia measures two squash from the school garden. The striped squash is 26 centimeters long and the dark green squash is 19 centimeters long. Which statement is true?",
      choices: [
        "The striped squash is 7 centimeters longer",
        "The dark green squash is 7 centimeters longer",
        "The striped squash is 9 centimeters longer",
      ],
      correct: 0,
    },
    show: {
      prompt:
        "A wooden spoon measures 13 inches and a metal fork measures 7 inches. How do their lengths compare?",
      choices: [
        "The metal fork is 6 inches longer than the wooden spoon",
        "The wooden spoon is 6 inches longer than the metal fork",
        "The wooden spoon is 20 inches longer than the metal fork",
      ],
      correct: 1,
      rubric: {
        what: "measuring two objects in the same standard unit and stating the exact length difference",
        notYet:
          "Adds the two measured lengths together or names the longer object without finding the numerical difference.",
        partly:
          "Subtracts accurately to find the difference, and needs a cue to name both the longer object and the standard unit.",
        yes: "Measures two objects in the same standard unit, computes the exact difference, and states the complete comparison with units.",
      },
    },
  },

  "ccss.math.2.md.b.5": {
    materials: "measuring tape, paper bar-model strips, and base-ten blocks",
    teach:
      "Length story problems within 100 use addition and subtraction just like other stories — always keeping the lengths in the same unit! Sketch a simple bar diagram to picture what happens. If two strings are tied end to end, ADD their lengths. If a piece is cut off a longer ribbon, SUBTRACT the cut length. Write an equation with a symbol like ? for the unknown length before you solve.",
    guided: {
      prompt:
        "A roll of blue painter's tape has 54 centimeters of tape. Mateo cuts off 18 centimeters to hang a map. Which equation and answer show how much tape remains?",
      choices: [
        "54 + 18 = 72 centimeters left",
        "54 - 18 = 44 centimeters left",
        "54 - 18 = 36 centimeters left",
      ],
      correct: 2,
      hint: "Cutting off tape removes length: subtract 10 from 54 to get 44, then subtract 8 more.",
    },
    practice: {
      prompt:
        "Priya ties a 27-inch string onto a 35-inch string to build a long kite tail. How long is the whole kite tail now?",
      choices: [
        "52 inches long",
        "62 inches long",
        "8 inches long",
      ],
      correct: 1,
    },
    sort: {
      prompt:
        "Match each length story within 100 to the equation and solution that model it.",
      pairs: [
        ["A 65 cm ribbon has 29 cm snipped off", "65 - 29 = ? (36 cm)"],
        ["A 38 ft hose joins a 24 ft hose", "38 + 24 = ? (62 ft)"],
        ["A bean vine grew from 46 cm to 81 cm", "46 + ? = 81 (35 cm)"],
        ["A 72 in board is 15 in longer than a shelf", "72 - 15 = ? (57 in)"],
      ],
    },
    check: {
      prompt:
        "A sunflower measured 48 centimeters tall on Monday. By Friday, it measured 73 centimeters tall. How many centimeters did the sunflower grow?",
      choices: [
        "25 centimeters",
        "35 centimeters",
        "121 centimeters",
      ],
      correct: 0,
    },
    reteach:
      "Draw one long bar across the page to stand for the full length, and split it into two pieces whenever lengths join or get snipped apart. Label each known section with its number and unit, and write a ? on the missing section. Seeing whether the full bar or one section is missing shows right away whether to add or subtract!",
    transfer: {
      setting: "In the woodworking corner",
      prompt:
        "A wooden trim strip starts at 80 centimeters long. Coach Ben saws off 24 centimeters for a birdhouse roof. How many centimeters of trim strip remain?",
      choices: [
        "64 centimeters remain",
        "56 centimeters remain",
        "66 centimeters remain",
      ],
      correct: 1,
    },
    show: {
      prompt:
        "Leo walks 36 meters from the classroom door to the gym, then walks 28 meters from the gym to the music room. How many meters did Leo walk in all?",
      choices: [
        "54 meters in all",
        "62 meters in all",
        "64 meters in all",
      ],
      correct: 2,
      rubric: {
        what: "solving addition and subtraction length story problems within 100 with diagrams and equations",
        notYet:
          "Picks the opposite operation from the story action or makes regrouping slips without checking a drawing.",
        partly:
          "Draws an accurate length bar diagram and needs light support writing the equation with an unknown or regrouping tens.",
        yes: "Models length stories within 100 using diagrams and equations with an unknown symbol, solves accurately, and labels the unit.",
      },
    },
  },

  "ccss.math.2.md.b.6": {
    materials: "0-to-100 open number line strips, dry-erase markers, and frog counters",
    teach:
      "A number line works like a super-long ruler starting at 0, where every equal gap stands for 1 unit! Whole numbers mark exact distances from 0. To add on a number line, hop FORWARD (right) in smart jumps of tens and ones: for 34 + 25, start at 34, hop +20 to 54, then hop +5 to 59! To subtract, hop BACKWARD (left): for 63 - 18, hop -10 to 53, -3 to 50, and -5 to 45!",
    guided: {
      prompt:
        "On an evenly spaced number line starting at 0, a point sits directly halfway between 40 and 50. Which whole number belongs at that point?",
      choices: [
        "45",
        "41",
        "55",
      ],
      correct: 0,
      hint: "Find the number sitting 5 equal steps after 40 and 5 equal steps before 50.",
    },
    practice: {
      prompt:
        "Start at 38 on a number line. Make two hops of +10 (landing on 48, then 58) and one hop of +6. Which equation do your hops represent?",
      choices: [
        "38 + 20 = 64",
        "38 + 26 = 64",
        "38 + 16 = 54",
      ],
      correct: 1,
    },
    sort: {
      prompt:
        "Match each labeled number-line hop path to the whole number where the hops land.",
      pairs: [
        ["Start at 25, hop forward +30, then +4", "Lands on 59"],
        ["Start at 72, hop backward -20, then -5", "Lands on 47"],
        ["Start at 46, hop forward +10, +10, +7", "Lands on 73"],
        ["Start at 84, hop backward -30, then -6", "Lands on 48"],
      ],
    },
    check: {
      prompt:
        "Starting at 61 on a number line, you hop backward 20 to 41, and then hop backward 4 more. Where do your hops land?",
      choices: [
        "On 85",
        "On 45",
        "On 37",
      ],
      correct: 2,
    },
    reteach:
      "Keep every ten-unit stretch the exact same width from 0 onward so lengths stay true! When hopping along an open number line, write each jump amount (+10, +5 or -10, -3) neatly above the curved arc and write each landing number directly underneath the tick mark so you can check every single jump.",
    transfer: {
      setting: "On the classroom floor line",
      prompt:
        "On a taped 0-to-100 floor number line, Zoe starts at 47 and adds 19 by taking one giant hop forward of +20 and one tiny step back of -1. Which number does Zoe land on?",
      choices: [
        "Number 67",
        "Number 66",
        "Number 68",
      ],
      correct: 1,
    },
    show: {
      prompt:
        "Which set of number-line hops accurately represents and solves 75 - 28?",
      choices: [
        "Start at 75, hop back 20 to 55, back 5 to 50, and back 3 to 47",
        "Start at 75, hop back 20 to 55, and back 8 to 53",
        "Start at 75, hop forward 20 to 95, and forward 8 to 103",
      ],
      correct: 0,
      rubric: {
        what: "locating whole numbers and showing sums and differences within 100 on a number line",
        notYet:
          "Places tick marks with uneven gaps or hops in the opposite direction when adding versus subtracting.",
        partly:
          "Locates whole numbers on a labeled number line and draws tens-and-ones hops with a starter model.",
        yes: "Marks whole numbers accurately on evenly spaced number lines and represents sums and differences within 100 with clear labeled hops.",
      },
    },
  },

  "ccss.math.2.md.c.7": {
    materials: "geared student analog clocks, digital time cards, and a.m./p.m. routine cards",
    teach:
      "An analog clock uses two hands: the shorter HOUR hand names the hour, and the longer MINUTE hand counts minutes. Every big numeral around the clock face marks a jump of 5 minutes! Start at 12 (zero minutes) and skip-count by 5s: 5, 10, 15, 20, 25, 30, 35, 40, 45, 50, 55. Label morning times from midnight to noon with a.m., and afternoon or evening times from noon to midnight with p.m.",
    guided: {
      prompt:
        "On an analog clock, the shorter hour hand sits just past 3, and the longer minute hand points directly at 4. Skip-count by 5s from 12 to 4. What time is it?",
      choices: [
        "3:04",
        "3:20",
        "4:15",
      ],
      correct: 1,
      hint: "The short hand names the hour 3, and the 4 marks 4 jumps of 5 minutes (5, 10, 15, 20).",
    },
    practice: {
      prompt:
        "Look at an analog clock where the hour hand sits halfway between 7 and 8, and the minute hand points straight down at 6. What digital time matches?",
      choices: [
        "8:30",
        "7:06",
        "7:30",
      ],
      correct: 2,
    },
    sort: {
      prompt:
        "Match each daily activity and clock hand position to the exact written time with a.m. or p.m.",
      pairs: [
        ["Eating breakfast at hour 7, minute hand on 3", "7:15 a.m."],
        ["Eating dinner at hour 6, minute hand on 5", "6:25 p.m."],
        ["Arriving at school at hour 8, minute hand on 2", "8:10 a.m."],
        ["Soccer practice after school at hour 4, minute hand on 9", "4:45 p.m."],
      ],
    },
    check: {
      prompt:
        "The hour hand is almost touching 10 (still between 9 and 10), and the minute hand points directly to 11. What time does the clock show?",
      choices: [
        "9:55",
        "10:55",
        "11:45",
      ],
      correct: 0,
    },
    reteach:
      "Watch the sneaky near-the-hour hand! As the minute hand swings around past 6 toward 12, the shorter hour hand slowly glides close to the next number, yet it STILL belongs to the earlier hour until the minute hand actually reaches 12. Trace a straight finger along the hour hand to find the two numbers it sits between, pick the earlier hour, and skip-count by 5s to the minute hand!",
    transfer: {
      setting: "During evening bedtime",
      prompt:
        "Leo puts on pajamas and climbs into bed for the night when the hour hand is past 8 and the minute hand points to 7. How should Leo write this time?",
      choices: [
        "8:35 a.m.",
        "8:07 p.m.",
        "8:35 p.m.",
      ],
      correct: 2,
    },
    show: {
      prompt:
        "Afternoon recess begins when the hour hand is past 1 and the minute hand points straight at 8. Which time matches accurately?",
      choices: [
        "1:40 a.m.",
        "1:40 p.m.",
        "8:05 p.m.",
      ],
      correct: 1,
      rubric: {
        what: "reading and writing time to the nearest five minutes using a.m. and p.m.",
        notYet:
          "Reads the minute numeral as single minutes (writing 3:04 for 3:20) or swaps the roles of the hour and minute hands.",
        partly:
          "Skip-counts by fives to read most times accurately, yet occasionally advances the hour early at :50 or :55 or reverses a.m. and p.m.",
        yes: "Reads and sets analog and digital clocks accurately to the nearest five minutes and pairs daily activities with a.m. or p.m.",
      },
    },
  },

  "ccss.math.2.md.c.8": {
    materials: "play dollar bills, plastic quarters, dimes, nickels, pennies, and price tags",
    teach:
      "Every coin has its own value regardless of size: a quarter is 25¢, a dime is 10¢, a nickel is 5¢, and a penny is 1¢. To count a mixed set of coins smoothly, sort them from greatest value to least value first! Count quarters first (25, 50, 75), then count on by tens for dimes, by fives for nickels, and by ones for pennies. Record cents with ¢ and dollars with $!",
    guided: {
      prompt:
        "Count this coin group sorted from greatest value to least: 1 quarter, 2 dimes, 1 nickel, and 3 pennies. What is the total?",
      choices: [
        "43¢",
        "58¢",
        "53¢",
      ],
      correct: 2,
      hint: "Start at 25¢, count by tens to 35¢ and 45¢, add 5¢ for the nickel to hit 50¢, then add 3 pennies.",
    },
    practice: {
      prompt:
        "Maya pulls 2 quarters, 1 dime, and 2 nickels out of her pocket. How much money does Maya have altogether?",
      choices: [
        "70¢",
        "65¢",
        "60¢",
      ],
      correct: 0,
    },
    sort: {
      prompt:
        "Match each group of bills or coins to its exact total written with the $ or ¢ symbol.",
      pairs: [
        ["1 quarter, 1 dime, and 2 pennies", "37¢"],
        ["3 dimes, 2 nickels, and 4 pennies", "44¢"],
        ["2 quarters, 3 dimes, and 1 nickel", "85¢"],
        ["1 five-dollar bill and 3 one-dollar bills", "$8"],
      ],
    },
    check: {
      prompt:
        "Sam has 85¢ in his coin pouch and spends 40¢ on a bookmark. How much money does Sam have left?",
      choices: [
        "$45",
        "45¢",
        "35¢",
      ],
      correct: 1,
    },
    reteach:
      "Line play coins across the top of a hundred chart in neat order: quarters first, dimes second, nickels third, and pennies last. Touch each coin once as you count on aloud: '25, 35, 45, 50, 51, 52.' Grouping identical coins side by side lets you skip-count steadily by tens or fives without switching back and forth.",
    transfer: {
      setting: "At the school book fair",
      prompt:
        "Tessa brings $15 to the book fair. She buys a comic book for $6 and a space poster for $4. How much money does Tessa still have?",
      choices: [
        "$5 left",
        "$9 left",
        "$10 left",
      ],
      correct: 0,
    },
    show: {
      prompt:
        "Eli has 1 quarter, 3 dimes, and 2 nickels, and he wants to buy a sticker sheet costing 75¢. How much more money does Eli need?",
      choices: [
        "5¢ more",
        "15¢ more",
        "10¢ more",
      ],
      correct: 2,
      rubric: {
        what: "counting mixed bills and coins and solving money stories using $ and ¢ symbols",
        notYet:
          "Counts coins one by one as single cents or swaps the values of a dime (10¢) and a nickel (5¢).",
        partly:
          "Counts mixed coins accurately when sorted greatest to least, and occasionally omits the $ or ¢ symbol.",
        yes: "Finds totals of mixed bills and coins accurately, solves one-step money stories, and records answers with $ or ¢.",
      },
    },
  },

  "ccss.math.2.md.d.10": {
    materials: "graphing mats, sticky notes, colored tiles, and single-unit bar graph grids",
    teach:
      "Picture graphs and single-unit bar graphs display survey data across up to four categories so we can compare counts clearly! In a single-unit bar graph, every grid box represents 1 item or 1 vote. Read the category labels and number scale carefully, trace from the top of each bar over to the scale, and use the counts to solve put-together, take-apart, and compare questions.",
    guided: {
      prompt:
        "A single-unit bar graph shows favorite recess games: 8 votes for swings, 5 votes for tag, 7 votes for slide, and 4 votes for jump rope. How many more children picked swings than jump rope?",
      choices: [
        "4 more children",
        "12 more children",
        "3 more children",
      ],
      correct: 0,
      hint: "Find the height of the swings bar (8) and the jump rope bar (4), then subtract to compare them.",
    },
    practice: {
      prompt:
        "On a picture graph where each star stands for 1 book read, Leo has 6 stars, Maya has 9 stars, Noah has 4 stars, and Ava has 7 stars. How many books did Maya and Noah read altogether?",
      choices: [
        "15 books altogether",
        "5 books altogether",
        "13 books altogether",
      ],
      correct: 2,
    },
    sort: {
      prompt:
        "Use this class pet bar graph (9 dogs, 6 cats, 3 birds, 5 turtles) to match each graph question to its answer.",
      pairs: [
        ["How many pets appear on the graph in all?", "23 pets"],
        ["How many fewer birds than dogs?", "6 fewer birds"],
        ["How many cats and turtles combined?", "11 pets"],
        ["Which group has the second-tallest bar?", "Cats (6 votes)"],
      ],
    },
    check: {
      prompt:
        "A monthly weather bar graph shows 10 sunny days, 4 rainy days, 6 cloudy days, and 2 windy days. How many more sunny days were there than rainy and windy days combined?",
      choices: [
        "6 more sunny days",
        "4 more sunny days",
        "8 more sunny days",
      ],
      correct: 1,
    },
    reteach:
      "Rest a ruler edge flat across the top of a bar so your eyes glide straight over to the matching number on the scale. When comparing two bars, align the ruler with the top of the shorter bar and count how many boxes the taller bar climbs ABOVE the ruler — that gap is the exact difference!",
    transfer: {
      setting: "At the cafeteria vote board",
      prompt:
        "Students built a single-unit bar graph for Friday lunch picks: 11 pizza, 7 tacos, 5 soup, and 8 pasta. How many fewer students chose soup than pizza?",
      choices: [
        "4 fewer students",
        "5 fewer students",
        "6 fewer students",
      ],
      correct: 2,
    },
    show: {
      prompt:
        "A picture graph (1 icon = 1 vote) shows favorite zoo animals: 8 lions, 5 penguins, 9 otters, and 6 giraffes. Which statement matches the graph?",
      choices: [
        "There are 28 votes in all, with 4 more otters than penguins",
        "There are 24 votes in all, with 3 more otters than penguins",
        "Lions earned the highest vote count of all four animals",
      ],
      correct: 0,
      rubric: {
        what: "creating and interpreting picture graphs and single-unit bar graphs up to four categories",
        notYet:
          "Reads a neighboring category label or adds two bars when asked how many more one category has than another.",
        partly:
          "Reads individual bar heights and finds sums accurately, and uses a straightedge to answer compare questions.",
        yes: "Builds labeled picture and single-unit bar graphs for up to four categories and solves put-together, take-apart, and compare problems accurately.",
      },
    },
  },

  "ccss.math.2.md.d.9": {
    materials: "inch rulers, assorted pencils and twigs, and blank whole-number line plot grids",
    teach:
      "A line plot organizes real measurement data right above a whole-number scale! First, measure a set of objects to the nearest whole unit, like inches or centimeters. Next, number the bottom line evenly from the shortest measurement to the longest measurement without skipping any whole numbers. Draw ONE X above the matching number for every single object you measured so you can spot the most common length immediately!",
    guided: {
      prompt:
        "Five pressed leaves measure 3 inches, 4 inches, 4 inches, 4 inches, and 6 inches. When you draw a line plot, how many X marks should be stacked above 4?",
      choices: [
        "1 X mark above 4",
        "3 X marks above 4",
        "4 X marks above 4",
      ],
      correct: 1,
      hint: "Count how many leaves in the list measured 4 inches; each measured leaf gets exactly one X.",
    },
    practice: {
      prompt:
        "A line plot of crayon lengths in inches shows two X marks above 2, four X marks above 3, three X marks above 4, and one X mark above 5. How many crayons were measured in all?",
      choices: [
        "10 crayons measured",
        "14 crayons measured",
        "4 crayons measured",
      ],
      correct: 0,
    },
    sort: {
      prompt:
        "Use this ribbon-length line plot (5 cm has 2 Xs, 6 cm has 4 Xs, 7 cm has 1 X, 8 cm has 3 Xs) to match each question to its answer.",
      pairs: [
        ["Which ribbon length came up most often?", "6 centimeters"],
        ["Which ribbon length came up least often?", "7 centimeters"],
        ["How many ribbons were measured in total?", "10 ribbons"],
        ["How many ribbons measured longer than 6 cm?", "4 ribbons"],
      ],
    },
    check: {
      prompt:
        "Six pencils measure 5, 6, 6, 8, 8, and 8 inches. Why must you still include 7 on the bottom scale of the line plot even though zero pencils measured 7 inches?",
      choices: [
        "So you can add one bonus X mark above 7",
        "Because 7 is the most frequent pencil length",
        "Because a whole-number scale keeps every number evenly spaced in order",
      ],
      correct: 2,
    },
    reteach:
      "Set each real measured object directly on a giant taped floor number line above its length! If three twigs measure 5 inches, line all three twigs up in a stack above 5. Then lift each twig away and draw one X where it sat. Remembering that every X replaces one real object keeps counts clear!",
    transfer: {
      setting: "In the nature lab",
      prompt:
        "Students measure 9 pinecones to the nearest centimeter and build a line plot: 4 cm has 1 X, 5 cm has 3 Xs, 6 cm has 4 Xs, and 7 cm has 1 X. What is the length difference between the longest and shortest pinecone?",
      choices: [
        "3 centimeters difference",
        "4 centimeters difference",
        "1 centimeter difference",
      ],
      correct: 0,
    },
    show: {
      prompt:
        "Eight seashells measure 2, 2, 3, 3, 3, 4, 5, and 5 inches. Which statement accurately describes the line plot for these shells?",
      choices: [
        "The tallest stack of Xs sits above 5 inches",
        "3 inches appears most often with 3 Xs, and there are 8 Xs in total",
        "There should be 10 Xs plotted along the scale",
      ],
      correct: 1,
      rubric: {
        what: "measuring objects to the nearest whole unit and displaying and reading data on a line plot",
        notYet:
          "Draws as many X marks as the length value itself (such as 4 Xs for one 4-inch leaf) or skips empty numbers on the scale.",
        partly:
          "Plots one X per object accurately above a prepared scale, and needs support finding total counts or interpreting empty marks.",
        yes: "Measures objects to the nearest whole unit, constructs an evenly spaced whole-number line plot with one mark per object, and interprets counts accurately.",
      },
    },
  },

  "ccss.math.2.nbt.a.1a": {
    materials: "base-ten hundred-flats, ten-rods, and bundles of ten craft sticks",
    teach:
      "Just as ten loose ones bundle together to form one ten, TEN TENS bundle together to form one single unit called a HUNDRED! Lay 10 ten-rods tightly side by side and count by tens: 10, 20, 30, 40, 50, 60, 70, 80, 90, 100. Now set 1 hundred-flat directly on top of those 10 ten-rods — it matches edge for edge! Ten tens and one hundred hold the exact same amount: 100.",
    guided: {
      prompt:
        "Lay 10 ten-rods neatly together on your desk. If you bundle all 10 ten-rods into one single base-ten block of equal value, which block do you get?",
      choices: [
        "1 single unit cube",
        "1 single ten-rod",
        "1 single hundred-flat",
      ],
      correct: 2,
      hint: "Ten groups of ten join together to form one large square block worth 100.",
    },
    practice: {
      prompt:
        "How many ten-rods equal the exact same value as 1 hundred-flat?",
      choices: [
        "100 ten-rods",
        "10 ten-rods",
        "1 ten-rod",
      ],
      correct: 1,
    },
    sort: {
      prompt:
        "Match each base-ten collection to whether it equals one hundred or does not equal one hundred.",
      pairs: [
        ["10 ten-rods laid tightly side by side", "Equals 100"],
        ["1 square hundred-flat", "Equals 100"],
        ["9 ten-rods plus 10 loose unit cubes", "Equals 100"],
        ["10 loose unit cubes", "Equals 10, not 100"],
      ],
    },
    check: {
      prompt:
        "Leo has 8 ten-rods sitting on his work mat. How many MORE ten-rods does he need so he can trade them for 1 hundred-flat?",
      choices: [
        "2 more ten-rods",
        "20 more ten-rods",
        "1 more ten-rod",
      ],
      correct: 0,
    },
    reteach:
      "Set 10 plastic ten-rods side by side inside a paper hundred-flat outline. First count the number of rods: 1, 2, 3, 4, 5, 6, 7, 8, 9, 10 rods. Next count their total value by tens: 10, 20, 30, 40, 50, 60, 70, 80, 90, 100! Swapping 10 ten-rods for 1 hundred-flat is completely fair because zero unit squares are added or lost.",
    transfer: {
      setting: "At the sticker pack table",
      prompt:
        "Gold star stickers are printed on strips of 10. Ms. Ortiz wants to gather exactly 100 stickers for a class reward jar. How many strips of 10 stickers does she need?",
      choices: [
        "100 strips of ten",
        "10 strips of ten",
        "5 strips of ten",
      ],
      correct: 1,
    },
    show: {
      prompt:
        "Which base-ten model represents the exact same amount as 1 hundred-flat?",
      choices: [
        "10 unit cubes lined in a row",
        "1 ten-rod and 0 unit cubes",
        "10 ten-rods grouped together",
      ],
      correct: 2,
      rubric: {
        what: "bundling ten tens into one hundred and recognizing their equivalence",
        notYet:
          "States that 100 is made of 100 ten-rods or confuses 10 loose ones with 10 tens.",
        partly:
          "Counts 10 ten-rods to 100 using physical blocks and needs prompting to state that 1 hundred equals 10 tens.",
        yes: "Bundles 10 ten-rods into 1 hundred-flat and clearly explains that 10 tens and 1 hundred hold the exact same value.",
      },
    },
  },

  "ccss.math.2.nbt.a.1b": {
    materials: "base-ten hundred-flats, H-T-O place-value mats, and numeral cards 100 to 900",
    teach:
      "Whole hundreds — 100, 200, 300, 400, 500, 600, 700, 800, and 900 — are built purely from hundred-flats with zero leftover tens and zero leftover ones! Lay 4 hundred-flats on your place-value mat and count by hundreds: 100, 200, 300, 400. In the numeral 400, the 4 means 4 hundreds, the middle 0 means 0 tens, and the right 0 means 0 ones.",
    guided: {
      prompt:
        "You set 7 hundred-flats in the hundreds column, zero rods in the tens column, and zero cubes in the ones column. Which numeral matches your model?",
      choices: [
        "700",
        "70",
        "707",
      ],
      correct: 0,
      hint: "Record 7 in the hundreds place, 0 in the empty tens place, and 0 in the empty ones place.",
    },
    practice: {
      prompt:
        "Look closely at the three-digit numeral 600. What do the two 0 digits tell you about its base-ten model?",
      choices: [
        "There are 60 loose tens and 6 loose ones",
        "There are 0 loose tens and 0 loose ones",
        "There are 6 tens and 0 hundreds",
      ],
      correct: 1,
    },
    sort: {
      prompt:
        "Match each whole-hundreds block model to its exact three-digit numeral.",
      pairs: [
        ["2 hundred-flats, 0 tens, 0 ones", "200"],
        ["5 hundred-flats, 0 tens, 0 ones", "500"],
        ["8 hundred-flats, 0 tens, 0 ones", "800"],
        ["9 hundred-flats, 0 tens, 0 ones", "900"],
      ],
    },
    check: {
      prompt:
        "How many hundred-flats do you place on your mat to build the number 300?",
      choices: [
        "30 hundred-flats",
        "300 hundred-flats",
        "3 hundred-flats",
      ],
      correct: 2,
    },
    reteach:
      "Place a three-column mat labeled Hundreds, Tens, and Ones on the desk. Lay 5 hundred-flats inside the Hundreds column while keeping the Tens and Ones columns totally blank. Write 5 under Hundreds, 0 under Tens, and 0 under Ones. Both zeros hold their empty columns open so 500 never shrinks into 5 or 50!",
    transfer: {
      setting: "In the supply closet",
      prompt:
        "Blank index cards arrive in sealed packs of 100 with no loose cards out. Mr. Diaz carries 8 sealed packs to the second-grade room. How many index cards did he bring?",
      choices: [
        "80 index cards",
        "800 index cards",
        "180 index cards",
      ],
      correct: 1,
    },
    show: {
      prompt:
        "Which place-value description matches the whole-hundred numeral 400?",
      choices: [
        "4 hundreds, 0 tens, and 0 ones",
        "4 tens, 0 hundreds, and 0 ones",
        "40 hundreds, 0 tens, and 0 ones",
      ],
      correct: 0,
      rubric: {
        what: "representing whole hundreds 100 to 900 as hundreds with zero tens and zero ones",
        notYet:
          "Writes 40 for 400 or says 400 requires 400 individual hundred-flats.",
        partly:
          "Counts hundred-flats by hundreds accurately, and uses a place-value chart to explain why two zeros appear in the numeral.",
        yes: "Builds and names whole hundreds from 100 to 900 out of hundred-flats only and explains the place-holder meaning of both zero digits.",
      },
    },
  },

  "ccss.math.2.nbt.a.2": {
    materials: "number-chart strips up to 1000, base-ten blocks, and skip-counting jump cards",
    teach:
      "Within 1000, you can start at ANY number and count forward by 1s, or skip-count in clean jumps by 5s, 10s, or 100s! Watch what happens across a new hundred: counting by 1s from 298 goes 299, 300, 301. Skip-counting by 5s goes 345, 350, 355, 360. Skip-counting by 10s goes 580, 590, 600, 610. Skip-counting by 100s steps cleanly through the hundreds digit: 400, 500, 600, 700!",
    guided: {
      prompt:
        "Continue counting forward by ones starting at 498: 498, 499, ___, 501, 502. Which number fills the blank?",
      choices: [
        "410",
        "500",
        "490",
      ],
      correct: 1,
      hint: "Adding 1 more to 499 completes a brand-new hundred, moving from the 400s to the 500s.",
    },
    practice: {
      prompt:
        "Skip-count forward by 5s starting at 235: 235, 240, 245, ___, 255. Which number belongs in the blank?",
      choices: [
        "246",
        "260",
        "250",
      ],
      correct: 2,
    },
    sort: {
      prompt:
        "Match each counting sequence within 1000 to the exact counting rule it follows.",
      pairs: [
        ["300, 400, 500, 600", "Skip-counting by 100s"],
        ["670, 680, 690, 700", "Skip-counting by 10s"],
        ["415, 420, 425, 430", "Skip-counting by 5s"],
        ["798, 799, 800, 801", "Counting by 1s"],
      ],
    },
    check: {
      prompt:
        "Skip-count forward by 10s starting at 770: 770, 780, 790, ___, 810. Which number fills the blank?",
      choices: [
        "800",
        "710",
        "890",
      ],
      correct: 0,
    },
    reteach:
      "Build tricky hundred-crossings right on your desk with base-ten blocks! Set out 5 hundred-flats and 9 ten-rods for 590. Add 1 more ten-rod: now 10 ten-rods bundle directly into a 6th hundred-flat, landing cleanly on 600! Watching ten tens turn into a fresh hundred makes crossing 300, 600, or 800 crystal clear.",
    transfer: {
      setting: "At the school read-a-thon",
      prompt:
        "Second graders read 100 pages each week starting from 300 pages. Skip-count forward by 100s for four more weeks: 300, 400, 500, 600, ___. What total do they reach?",
      choices: [
        "610 pages",
        "650 pages",
        "700 pages",
      ],
      correct: 2,
    },
    show: {
      prompt:
        "Which sequence skip-counts forward accurately by 5s across a hundred boundary?",
      choices: [
        "685, 690, 695, 610, 615",
        "685, 690, 695, 700, 705",
        "685, 690, 700, 705, 710",
      ],
      correct: 1,
      rubric: {
        what: "counting forward by 1s and skip-counting by 5s, 10s, and 100s within 1000",
        notYet:
          "Drops back a hundred at boundaries (such as 695 followed by 610) or shifts jump size mid-count.",
        partly:
          "Skip-counts by 5s, 10s, and 100s smoothly within a hundred and uses blocks when crossing into the next hundred.",
        yes: "Counts forward from any number and skip-counts smoothly by 5s, 10s, and 100s within 1000, including across hundred boundaries.",
      },
    },
  },

  "ccss.math.2.nbt.a.3": {
    materials: "base-ten blocks, place-value arrow cards, and three-way number charts",
    teach:
      "Every three-digit number up to 1000 can be shown in three matching ways! First is the base-ten NUMERAL: 427. Second is the NUMBER NAME in words: four hundred twenty-seven. Third is EXPANDED FORM, which stretches out the value of each digit: 400 + 20 + 7. Watch closely when a zero appears: in 508, there are zero tens, so expanded form is 500 + 8 and the word name is five hundred eight!",
    guided: {
      prompt:
        "Stretch the numeral 364 into expanded form showing the value of its hundreds, tens, and ones. Which expanded form matches 364?",
      choices: [
        "3 + 6 + 4",
        "300 + 6 + 40",
        "300 + 60 + 4",
      ],
      correct: 2,
      hint: "The 3 stands for 300, the 6 stands for 60, and the 4 stands for 4.",
    },
    practice: {
      prompt:
        "Which base-ten numeral matches the number name 'seven hundred nine'?",
      choices: [
        "709",
        "790",
        "7009",
      ],
      correct: 0,
    },
    sort: {
      prompt:
        "Match each number form on the left to the exact same value written in a different form.",
      pairs: [
        ["600 + 40 + 2", "642"],
        ["Eight hundred fifty", "800 + 50"],
        ["407", "Four hundred seven"],
        ["900 + 10 + 3", "Nine hundred thirteen"],
      ],
    },
    check: {
      prompt:
        "Read the expanded form 500 + 30 + 6. What is this number written in words?",
      choices: [
        "Five hundred sixty-three",
        "Five hundred thirty-six",
        "Three hundred fifty-six",
      ],
      correct: 1,
    },
    reteach:
      "Stack place-value arrow cards neatly on top of one another: lay 600 on the bottom, 20 in the middle, and 9 on top to read 629! Slide the three cards gently apart and you immediately reveal the expanded form 600 + 20 + 9. When a number has zero tens (like 600 and 9), the middle 0 from 600 shines right through to show 609!",
    transfer: {
      setting: "At the school raffle board",
      prompt:
        "The winning raffle ticket displays 'six hundred eighty-one' in words. Which numeral and expanded form match that ticket?",
      choices: [
        "681 and 600 + 80 + 1",
        "618 and 600 + 10 + 8",
        "681 and 6 + 8 + 1",
      ],
      correct: 0,
    },
    show: {
      prompt:
        "Which group shows the numeral, word name, and expanded form for the exact same three-digit number?",
      choices: [
        "804, eight hundred forty, 800 + 40",
        "840, eight hundred four, 800 + 4",
        "804, eight hundred four, 800 + 4",
      ],
      correct: 2,
      rubric: {
        what: "reading, writing, and converting numbers up to 1000 across numeral, word, and expanded forms",
        notYet:
          "Writes 7009 for seven hundred nine or records digit faces (3 + 6 + 4) instead of place values in expanded form.",
        partly:
          "Converts between numerals and expanded form reliably when all digits are nonzero, and uses a place-value chart when a zero appears.",
        yes: "Reads, writes, and converts three-digit numbers up to 1000 accurately among numerals, word names, and expanded form, including numbers with zero digits.",
      },
    },
  },

  "ccss.math.2.nbt.a.4": {
    materials: "base-ten flats, rods, and cubes, H-T-O mats, and symbol cards for >, =, and <",
    teach:
      "To compare two three-digit numbers, ALWAYS inspect the biggest place value on the left first — the HUNDREDS! Look at 412 and 398: even though 9 and 8 are bigger single digits than 1 and 2, 412 holds 4 hundred-flats while 398 holds only 3 hundred-flats, so 412 > 398! Whenever the hundreds digits tie, check the TENS next, and check the ONES last.",
    guided: {
      prompt:
        "Compare 506 and 499 by checking the hundreds place first. Which comparison statement is true?",
      choices: [
        "506 > 499",
        "506 < 499",
        "506 = 499",
      ],
      correct: 0,
      hint: "Five hundred-flats always outweigh four hundred-flats, regardless of the tens and ones digits.",
    },
    practice: {
      prompt:
        "Both 648 and 672 hold 6 hundreds. Inspect their tens digits next to choose the true comparison.",
      choices: [
        "648 > 672",
        "648 = 672",
        "648 < 672",
      ],
      correct: 2,
    },
    sort: {
      prompt:
        "Match each pair of three-digit numbers to the symbol that makes the comparison true.",
      pairs: [
        ["715 ___ 698", "> (is greater than)"],
        ["382 ___ 389", "< (is less than)"],
        ["450 ___ 400 + 50", "= (is equal to)"],
        ["821 ___ 819", "> (is greater than)"],
      ],
    },
    check: {
      prompt:
        "Why is 310 greater than 299 even though 299 has two nines?",
      choices: [
        "Because 310 has a larger ones digit than 299",
        "Because 310 has 3 hundreds while 299 has only 2 hundreds",
        "Because 310 has more total digits than 299",
      ],
      correct: 1,
    },
    reteach:
      "Stack one three-digit number directly above the other inside an H-T-O grid so hundreds align with hundreds, tens with tens, and ones with ones. Hide the tens and ones columns under a sticky note first! If the hundreds digits differ, you already found the greater number — only slide the sticky note over when the hundreds match!",
    transfer: {
      setting: "At the school penny drive",
      prompt:
        "Room 12 gathered 543 pennies and Room 14 gathered 539 pennies. Which comparison accurately shows which room gathered more pennies?",
      choices: [
        "543 < 539 because 3 ones is less than 9 ones",
        "543 = 539 because both numbers start with 5 hundreds",
        "543 > 539 because 4 tens is greater than 3 tens",
      ],
      correct: 2,
    },
    show: {
      prompt:
        "Inspect the digits from left to right carefully. Which comparison statement is TRUE?",
      choices: [
        "702 > 689",
        "702 < 689",
        "702 = 720",
      ],
      correct: 0,
      rubric: {
        what: "comparing three-digit numbers digit by digit from hundreds to ones using >, =, and <",
        notYet:
          "Chooses the greater number based on the largest individual digit anywhere in the numeral (calling 499 greater than 506).",
        partly:
          "Compares hundreds and tens accurately with blocks, yet double-checks a symbol poster to orient > and <.",
        yes: "Compares three-digit numbers starting with hundreds, then tens, then ones, records >, =, or < accurately, and justifies why more hundreds win.",
      },
    },
  },

  "ccss.math.2.nbt.b.6": {
    materials: "base-ten rods and unit cubes, place-value mats, and colored highlighters",
    teach:
      "When adding three or four two-digit numbers such as 24 + 17 + 36, two strong strategies help you stay organized! Strategy 1: SPOT MAKE-TEN PAIRS in the ones place — 24 and 36 have 4 + 6 = 10 ones, so 24 + 36 = 60, and 60 + 17 = 77! Strategy 2: ADD ALL TENS, THEN ALL ONES — 20 + 10 + 30 = 60, 4 + 7 + 6 = 17, and 60 + 17 = 77. Both strategies give the exact same sum!",
    guided: {
      prompt:
        "Look at 18 + 25 + 32. Notice the ones digits 8 and 2 make 10! Pair 18 + 32 first to reach 50, then add 25. What is the sum?",
      choices: [
        "65",
        "75",
        "85",
      ],
      correct: 1,
      hint: "Join 50 and 25 by adding 5 tens plus 2 tens to make 70, plus 5 ones.",
    },
    practice: {
      prompt:
        "Add these four two-digit numbers by grouping friendly tens and ones: 14 + 23 + 16 + 27. What is the total?",
      choices: [
        "80",
        "70",
        "90",
      ],
      correct: 0,
    },
    sort: {
      prompt:
        "Match each multi-addend two-digit addition problem to its exact sum.",
      pairs: [
        ["25 + 15 + 34", "74"],
        ["12 + 28 + 19", "59"],
        ["31 + 22 + 19", "72"],
        ["15 + 15 + 25 + 25", "80"],
      ],
    },
    check: {
      prompt:
        "Mia adds 26 + 13 + 24 by pairing 26 + 24 = 50 and adding 13 to get 63. Noah adds all tens (20 + 10 + 20 = 50) and all ones (6 + 3 + 4 = 13) to get 63. Whose strategy works?",
      choices: [
        "Only Mia's pairing strategy works",
        "Only Noah's tens-and-ones strategy works",
        "Both strategies work and land on the exact same sum of 63",
      ],
      correct: 2,
    },
    reteach:
      "Highlight two addends whose ones digits snap together into a 10 — like 17 and 23 (7 + 3 = 10) — and combine those first to reach a clean decade number! Then add the remaining numbers onto that decade. You can also place all ten-rods on the left and all unit cubes on the right, trade each set of 10 cubes for a new ten-rod, and count!",
    transfer: {
      setting: "At the food drive table",
      prompt:
        "Three classrooms donated soup cans: 27 cans from Room A, 19 cans from Room B, and 23 cans from Room C. How many soup cans did all three rooms donate altogether?",
      choices: [
        "69 soup cans",
        "59 soup cans",
        "79 soup cans",
      ],
      correct: 0,
    },
    show: {
      prompt:
        "Use grouping or tens-and-ones strategies to find the exact sum of 19 + 24 + 21 + 16.",
      choices: [
        "78",
        "80",
        "82",
      ],
      correct: 1,
      rubric: {
        what: "adding up to four two-digit numbers using place-value and grouping strategies",
        notYet:
          "Omits one of the addends or leaves out the extra ten composed when the ones digits sum past 10.",
        partly:
          "Adds three two-digit numbers accurately in written order, and spots make-ten pairs with a visual highlight.",
        yes: "Adds three or four two-digit numbers accurately by grouping friendly tens and ones and verifies the total using a second method.",
      },
    },
  },

  "ccss.math.2.nbt.b.7": {
    materials: "base-ten hundred-flats, ten-rods, unit cubes, and H-T-O mats",
    teach:
      "Base-ten blocks and drawings make adding and subtracting within 1000 clear and concrete! Combine hundreds with hundreds, tens with tens, and ones with ones. Whenever 10 or more ones collect, COMPOSE 10 ones into 1 new ten-rod! Whenever 10 or more tens collect, COMPOSE 10 tens into 1 new hundred-flat! When subtracting, if a column does not have enough pieces to take away, DECOMPOSE 1 ten into 10 ones or 1 hundred into 10 tens.",
    guided: {
      prompt:
        "Model 347 + 236 with base-ten blocks. Because 7 ones + 6 ones = 13 ones, trade 10 ones for 1 new ten-rod. What is 347 + 236?",
      choices: [
        "573",
        "5713",
        "583",
      ],
      correct: 2,
      hint: "After bundling 10 ones into 1 extra ten-rod, count 5 hundreds, 8 tens, and 3 leftover ones.",
    },
    practice: {
      prompt:
        "Draw base-ten pieces to subtract 524 - 162. You have 2 tens and need to subtract 6 tens, so trade 1 hundred-flat for 10 ten-rods. What is 524 - 162?",
      choices: [
        "442",
        "362",
        "372",
      ],
      correct: 1,
    },
    sort: {
      prompt:
        "Match each three-digit addition or subtraction problem to its exact sum or difference.",
      pairs: [
        ["245 + 138", "383"],
        ["470 + 260", "730"],
        ["643 - 218", "425"],
        ["512 - 140", "372"],
      ],
    },
    check: {
      prompt:
        "To model 405 - 128 with base-ten blocks, notice there are 0 ten-rods in the tens column! Which trade prepares you to subtract cleanly?",
      choices: [
        "Trade 1 hundred for 10 tens, then trade 1 ten for 10 ones to find 277",
        "Take 5 away from 8 to get 3 and record 323",
        "Trade 1 hundred directly for 10 ones to find 307",
      ],
      correct: 0,
    },
    reteach:
      "Use quick base-ten drawings: draw large squares for hundreds, straight sticks for tens, and small dots for ones. While adding, circle any 10 dots and draw an arrow transforming them into 1 new ten-stick, or circle 10 sticks to form 1 new hundred-square. While subtracting, cross out 1 hundred-square and draw 10 fresh ten-sticks in the tens column whenever you need more tens — the total value never changes!",
    transfer: {
      setting: "At the school book room",
      prompt:
        "The library shelving unit holds 356 nonfiction books and 275 fiction books. How many books rest on the shelving unit altogether?",
      choices: [
        "521 books",
        "631 books",
        "621 books",
      ],
      correct: 1,
    },
    show: {
      prompt:
        "Use a base-ten drawing or place-value strategy to subtract 731 - 254. What is the difference?",
      choices: [
        "523",
        "487",
        "477",
      ],
      correct: 2,
      rubric: {
        what: "adding and subtracting within 1000 using base-ten models and regrouping",
        notYet:
          "Subtracts the smaller digit from the larger digit in each column regardless of top/bottom position or drops a newly composed ten or hundred.",
        partly:
          "Solves three-digit problems needing one regrouping accurately, and uses a guided base-ten sketch for double regrouping or zeros.",
        yes: "Adds and subtracts accurately within 1000 using models or drawings and clearly explains every trade between ones, tens, and hundreds.",
      },
    },
  },

  "ccss.math.2.nbt.b.8": {
    materials: "H-T-O flip cards, base-ten flats and rods, and open number lines",
    teach:
      "You can mentally jump 10 or 100 up or down from any number from 100 to 900 without writing a single mark! Adding or subtracting 100 shifts ONLY the hundreds digit: 538 + 100 = 638 and 538 - 100 = 438. Adding or subtracting 10 shifts the tens place: 538 + 10 = 548. Watch closely at 9 tens or 0 tens: 294 + 10 rolls up into 304, and 405 - 10 rolls back into 395!",
    guided: {
      prompt:
        "Start at 642 in your head and add 100. Which digit shifts, and what number do you reach?",
      choices: [
        "The hundreds digit increases by 1 to make 742",
        "The tens digit increases by 1 to make 652",
        "The ones digit increases by 1 to make 643",
      ],
      correct: 0,
      hint: "Adding 100 brings in 1 extra hundred-flat while leaving the 4 tens and 2 ones unchanged.",
    },
    practice: {
      prompt:
        "Mentally subtract 10 from 306. Think of 306 as 30 tens and 6 ones, then step back 1 ten! What is 306 - 10?",
      choices: [
        "206",
        "296",
        "316",
      ],
      correct: 1,
    },
    sort: {
      prompt:
        "Match each mental jump of 10 or 100 to its exact resulting three-digit number.",
      pairs: [
        ["473 + 10", "483"],
        ["473 - 100", "373"],
        ["295 + 10", "305"],
        ["819 - 10", "809"],
      ],
    },
    check: {
      prompt:
        "Mentally compute 592 + 10. Why do BOTH the hundreds digit and the tens digit change this time?",
      choices: [
        "Because adding 10 automatically adds 100 as well",
        "Because the ones digit turns into zero",
        "Because 9 tens plus 1 more ten bundles into a new hundred, making 602",
      ],
      correct: 2,
    },
    reteach:
      "Picture three big flip-cards lined up for 507: 5 in the hundreds, 0 in the tens, and 7 in the ones. For +100 or -100, flip ONLY the left card! For -10 on 507, read the first two cards together as '50 tens,' flip 50 tens back one step to '49 tens,' keep the 7 ones right where it sits, and you read 497 immediately!",
    transfer: {
      setting: "At the carnival ticket booth",
      prompt:
        "A raffle jar holds 785 paper tickets. A helper places one fresh bundle of 100 tickets inside the jar. How many tickets are in the jar now?",
      choices: [
        "795 tickets",
        "885 tickets",
        "685 tickets",
      ],
      correct: 1,
    },
    show: {
      prompt:
        "Start at 604. Which pair accurately lists 10 less than 604 first, followed by 100 less than 604?",
      choices: [
        "594 and 504",
        "614 and 704",
        "504 and 594",
      ],
      correct: 0,
      rubric: {
        what: "mentally adding and subtracting 10 or 100 from three-digit numbers 100 to 900",
        notYet:
          "Adjusts an unintended place-value digit or counts by ones rather than reasoning with tens and hundreds.",
        partly:
          "Computes mental jumps of 10 and 100 smoothly within a hundred, and checks blocks when crossing a hundred boundary.",
        yes: "Mentally determines 10 more, 10 less, 100 more, and 100 less for numbers 100 to 900, including across boundaries, and names which digits change.",
      },
    },
  },

  "ccss.math.2.nbt.b.9": {
    materials: "base-ten blocks, place-value recording sheets, and strategy cards",
    teach:
      "Explaining WHY an adding or subtracting strategy works shows deep place-value mastery! Every reliable strategy rests on the true value of hundreds, tens, and ones and the properties of operations. When you solve 247 + 135 by adding 200 + 100 = 300, 40 + 30 = 70, and 7 + 5 = 12, then totaling 300 + 70 + 12 = 382, it works because you kept every digit's exact place value intact!",
    guided: {
      prompt:
        "To add 38 + 25, Zoe adds 38 + 2 = 40 first, and then adds 40 + 23 = 63. Why does Zoe's strategy produce the exact same sum as 38 + 25?",
      choices: [
        "Because she replaced 25 with 20 and left out the 5",
        "Because she split 25 into 2 + 23 and moved 2 to make a friendly 40 without changing the total",
        "Because adding 2 increases any two-digit number by one ten",
      ],
      correct: 1,
      hint: "Verify whether 2 + 23 still totals 25 — no cubes were gained or thrown away.",
    },
    practice: {
      prompt:
        "When Kai adds 168 + 254, he adds 8 ones + 4 ones = 12 ones, writes 2 in the ones place, and places a small 1 above the tens column. Why does that small 1 represent 10 rather than 1?",
      choices: [
        "Because it is written above the ones column",
        "Because 12 minus 2 leaves 1 single unit cube",
        "Because it stands for 1 ten-rod composed from 10 bundled ones",
      ],
      correct: 2,
    },
    sort: {
      prompt:
        "Match each student's mental or written strategy to the place-value justification explaining why it works.",
      pairs: [
        ["Solve 49 + 36 as 50 + 35 = 85", "Moved 1 one from 36 to 49 so the total stayed 85"],
        ["Solve 73 - 29 as 73 - 30 + 1 = 44", "Subtracted 1 extra with 30, then restored 1"],
        ["Solve 240 + 150 as (200 + 100) + (40 + 50)", "Added like place-value units separately"],
        ["Check 62 - 27 = 35 using 35 + 27 = 62", "Addition and subtraction are inverse operations"],
      ],
    },
    check: {
      prompt:
        "To solve 81 - 36, Amir rewrites 81 as 70 + 11 so he can subtract 70 - 30 = 40 and 11 - 6 = 5 to get 45. Why is rewriting 81 as 70 + 11 completely valid?",
      choices: [
        "Because 1 ten was unbundled into 10 ones, and 70 + 11 still equals 81",
        "Because 70 + 11 equals 91, which makes subtracting simpler",
        "Because subtraction always reduces the tens place by 10 automatically",
      ],
      correct: 0,
    },
    reteach:
      "Build base-ten blocks beside every step of a student's strategy to prove why it works! For 47 + 28, try adding 47 + 30 = 77 and subtracting 2 to reach 75. Lay 3 ten-rods (30) next to 47, spot that 30 is 2 cubes more than 28, and remove those 2 extra cubes to reveal 75. The blocks show each step preserves the exact true total!",
    transfer: {
      setting: "During math talk circle",
      prompt:
        "To solve 324 + 199, Hannah adds 324 + 200 to get 524, then subtracts 1 to finish with 523. Why does Hannah subtract 1 at the end?",
      choices: [
        "Because 324 carries 1 extra hundred",
        "Because 200 is 1 less than 199",
        "Because 200 is 1 more than 199, so subtracting 1 adjusts back to adding 199",
      ],
      correct: 2,
    },
    show: {
      prompt:
        "Dev computes 153 + 249 by adding 100 + 200 = 300, 50 + 40 = 90, and 3 + 9 = 12, then finding 300 + 90 + 12 = 402. Which explanation justifies why his work succeeds?",
      choices: [
        "He skipped the tens digits and combined only the largest digits",
        "He broke each number into hundreds, tens, and ones, added like units, and composed 10 tens into 1 new hundred",
        "He swapped digits inside 153 to turn it into 351",
      ],
      correct: 1,
      rubric: {
        what: "using place value and properties of operations to justify why adding and subtracting strategies work",
        notYet:
          "Says 'that is just how the steps go' without connecting actions to hundreds, tens, ones, or decomposing numbers.",
        partly:
          "Demonstrates with blocks that a strategy reaches the same total, and needs prompting to state why regrouping or compensation keeps the value equal.",
        yes: "Justifies addition and subtraction strategies clearly using words, models, or drawings tied to place value and properties of operations.",
      },
    },
  },

  "ccss.math.2.oa.a.1": {
    materials: "two-color counters, bar-diagram mats, and base-ten blocks",
    teach:
      "Story problems within 100 can take ONE step or TWO steps! Play the story in your mind like a short movie before choosing operations. Ask, 'What happens first, and what happens next?' On a two-step problem, draw a bar diagram or write an equation for Step 1, find the middle total, and carry that middle total right into Step 2! Always reread the final question to verify your answer.",
    guided: {
      prompt:
        "An art shelf held 34 glue sticks. Ms. Park added 18 more glue sticks, and then students used 12 glue sticks during craft time. How many glue sticks remain on the shelf?",
      choices: [
        "52 glue sticks",
        "22 glue sticks",
        "40 glue sticks",
      ],
      correct: 2,
      hint: "Complete Step 1 first by finding 34 + 18 = 52, then subtract the 12 used glue sticks.",
    },
    practice: {
      prompt:
        "Noah picked 28 apples at the orchard. His older sister picked 15 MORE apples than Noah. How many apples did his sister pick?",
      choices: [
        "43 apples",
        "13 apples",
        "33 apples",
      ],
      correct: 0,
    },
    sort: {
      prompt:
        "Match each one-step or two-step story within 100 to the exact solution steps that match the action.",
      pairs: [
        ["Had 45 stickers, gave away 17, then earned 12 more", "45 - 17 = 28, then 28 + 12 = 40"],
        ["19 red beads and 26 blue beads; 15 used on a necklace", "19 + 26 = 45, then 45 - 15 = 30"],
        ["64 crayons in a tub; 28 are snapped, how many whole?", "64 - 28 = 36 crayons"],
        ["37 birds on a fence; some fly away, leaving 19", "37 - ? = 19, so 18 birds"],
      ],
    },
    check: {
      prompt:
        "A baker made 42 blueberry muffins and 29 banana muffins in the morning. By lunchtime, she had sold 35 muffins. How many muffins are left?",
      choices: [
        "71 muffins left",
        "36 muffins left",
        "46 muffins left",
      ],
      correct: 1,
    },
    reteach:
      "Fold a sheet of paper down the middle to make a 'Step 1' box on the left and a 'Step 2' box on the right. Model the very first action in Step 1 with base-ten blocks and circle your middle answer. Draw an arrow sliding that circled number over into Step 2 to finish the second action so you never stop halfway!",
    transfer: {
      setting: "At the school carnival",
      prompt:
        "Eli wins 36 tickets at the ring toss and 24 tickets at the beanbag toss. He trades 45 tickets for a kaleidoscope. How many tickets does Eli have left?",
      choices: [
        "15 tickets left",
        "60 tickets left",
        "25 tickets left",
      ],
      correct: 0,
    },
    show: {
      prompt:
        "Fifty-three children rode on a school bus. At the first stop, 16 children stepped off and 9 new children climbed aboard. How many children ride on the bus now?",
      choices: [
        "37 children on the bus",
        "28 children on the bus",
        "46 children on the bus",
      ],
      correct: 2,
      rubric: {
        what: "solving one- and two-step addition and subtraction story problems within 100",
        notYet:
          "Stops after finding the Step 1 intermediate number or selects an operation from a single word without tracking the story action.",
        partly:
          "Solves one-step stories independently and completes two-step stories when the two actions are separated into boxes.",
        yes: "Models and solves one- and two-step story problems of all types within 100 accurately and shows how the two steps connect.",
      },
    },
  },

  "ccss.math.2.oa.c.3": {
    materials: "two-color counters, ten frames, and partner-pair mats",
    teach:
      "To decide whether a group of up to 20 objects is EVEN or ODD, pair the objects up two by two like partners walking side by side! Whenever EVERY object has a partner with zero left over, the number is EVEN (2, 4, 6, 8, 10, 12, 14, 16, 18, 20), and you can write it as the sum of two EQUAL addends, like 14 = 7 + 7! Whenever 1 single object stands alone without a partner, the number is ODD.",
    guided: {
      prompt:
        "Arrange 14 counters into two matching rows so every counter pairs directly across from a partner. Is 14 odd or even, and which equal-addends equation proves it?",
      choices: [
        "Even, because 14 = 7 + 7",
        "Odd, because 14 = 7 + 7",
        "Even, because 14 = 8 + 6 only",
      ],
      correct: 0,
      hint: "When both rows match evenly with zero leftover counters, the number is even and shows a doubles sum.",
    },
    practice: {
      prompt:
        "Maya pairs up 15 seashells two by two. She builds 7 complete pairs and has 1 lone seashell left over. What does this show about 15?",
      choices: [
        "15 is even because she made 7 full pairs",
        "15 is even because it is greater than 10",
        "15 is odd because 1 seashell has no partner",
      ],
      correct: 2,
    },
    sort: {
      prompt:
        "Sort each number up to 20 into Even (splits into two equal addends) or Odd (leaves 1 over when paired).",
      pairs: [
        ["12 (6 + 6)", "Even number"],
        ["18 (9 + 9)", "Even number"],
        ["13 (6 pairs and 1 left over)", "Odd number"],
        ["19 (9 pairs and 1 left over)", "Odd number"],
      ],
    },
    check: {
      prompt:
        "Which equation demonstrates that 16 is an even number by showing two equal addends?",
      choices: [
        "16 = 10 + 6",
        "16 = 8 + 8",
        "16 = 9 + 7",
      ],
      correct: 1,
    },
    reteach:
      "Deal counters one by one into two bowls — 'one for left, one for right' — until every counter is placed. Count each bowl! If both bowls hold the exact same count (like 9 and 9 for 18), the number is EVEN and the two bowls give you the doubles equation 18 = 9 + 9. If one bowl holds 1 extra counter (like 9 and 8 for 17), the number is ODD!",
    transfer: {
      setting: "During partner dancing",
      prompt:
        "Eighteen second graders line up in pairs for a square dance. Will every student have a dance partner, and how many pairs will form?",
      choices: [
        "No, 1 student waits out because 18 is odd",
        "Yes, they form 8 pairs because 8 + 8 = 18",
        "Yes, every student has a partner in 9 pairs because 9 + 9 = 18",
      ],
      correct: 2,
    },
    show: {
      prompt:
        "Examine the numbers 11, 16, and 20. Which statement accurately describes all three?",
      choices: [
        "11 is odd, while 16 (8 + 8) and 20 (10 + 10) are even",
        "11 and 20 are odd, while 16 is even",
        "All three numbers are even because each has two digits",
      ],
      correct: 0,
      rubric: {
        what: "identifying odd and even numbers up to 20 and writing even numbers as two equal addends",
        notYet:
          "Guesses odd or even without pairing objects or records unequal addends such as 10 + 6 as the equal-addends equation.",
        partly:
          "Identifies odd and even groups accurately by pairing counters, and writes the equal-addends equation with one prompt.",
        yes: "Determines whether any group up to 20 is odd or even by pairing and expresses even numbers as the sum of two equal addends.",
      },
    },
  },

  "ccss.math.2.oa.c.4": {
    materials: "square tiles, egg-carton trays, and array-mat cards up to 5 by 5",
    teach:
      "An ARRAY arranges objects neatly in equal ROWS (running across) and equal COLUMNS (running up and down). You can find the total in an array up to 5 by 5 by adding the equal rows or equal columns! For 3 rows with 4 stars in every row, add the rows: 4 + 4 + 4 = 12! Or add the 4 columns of 3 stars each: 3 + 3 + 3 + 3 = 12. Both repeated-addition equations match the exact same array!",
    guided: {
      prompt:
        "A baking tray shows 3 equal rows going across, with 5 blueberry muffins in each row. Which repeated-addition equation finds the total by adding the rows?",
      choices: [
        "3 + 5 = 8 muffins",
        "5 + 5 + 5 = 15 muffins",
        "3 + 3 + 3 = 9 muffins",
      ],
      correct: 1,
      hint: "Count 3 rows across, so add the number 5 three times.",
    },
    practice: {
      prompt:
        "A sticker array has 4 rows and 3 columns (3 stickers across each row). Which row-addition equation finds the total number of stickers?",
      choices: [
        "3 + 3 + 3 + 3 = 12 stickers",
        "4 + 4 + 4 + 4 = 16 stickers",
        "4 + 3 = 7 stickers",
      ],
      correct: 0,
    },
    sort: {
      prompt:
        "Match each rectangular array description to its exact repeated-addition equation.",
      pairs: [
        ["2 rows with 5 tiles in each row", "5 + 5 = 10"],
        ["4 rows with 4 tiles in each row", "4 + 4 + 4 + 4 = 16"],
        ["5 rows with 3 tiles in each row", "3 + 3 + 3 + 3 + 3 = 15"],
        ["3 rows with 2 tiles in each row", "2 + 2 + 2 = 6"],
      ],
    },
    check: {
      prompt:
        "Look at an array with 4 rows of 5 counters (5 across each row and 4 down each column). Which TWO repeated-addition equations both match this array?",
      choices: [
        "4 + 5 = 9 and 5 + 4 = 9",
        "5 + 5 + 5 = 15 and 4 + 4 + 4 = 12",
        "5 + 5 + 5 + 5 = 20 and 4 + 4 + 4 + 4 + 4 = 20",
      ],
      correct: 2,
    },
    reteach:
      "Glide a pencil flat underneath each horizontal row of an array as you count aloud: '4 in the top row, plus 4 in the middle row, plus 4 in the bottom row.' Write one addend each time your pencil slides down a row! Then stand your pencil vertically to sweep across every column and write the matching column sum.",
    transfer: {
      setting: "In the school garden bed",
      prompt:
        "Students plant radish seeds in a neat rectangular plot with 5 equal rows and 5 seeds in every row. How many radish seeds did they plant in all?",
      choices: [
        "10 radish seeds (5 + 5)",
        "25 radish seeds (5 + 5 + 5 + 5 + 5)",
        "20 radish seeds (5 + 5 + 5 + 5)",
      ],
      correct: 1,
    },
    show: {
      prompt:
        "An egg carton holds 2 rows with 4 eggs in each row. Which equation finds the total by adding the 4 columns of 2 eggs each?",
      choices: [
        "4 + 2 = 6 eggs",
        "4 + 4 + 4 = 12 eggs",
        "2 + 2 + 2 + 2 = 8 eggs",
      ],
      correct: 2,
      rubric: {
        what: "finding totals in arrays up to 5 by 5 and writing matching repeated-addition equations",
        notYet:
          "Adds the row count plus the column count (such as 3 + 5) instead of repeatedly adding equal groups.",
        partly:
          "Finds array totals accurately by counting or skip-counting, and needs a visual cue to write the repeated-addition equation.",
        yes: "Determines the total in any rectangular array up to 5 by 5 by adding equal rows or columns and writes the matching repeated-addition equation.",
      },
    },
  },
};
