/**
 * Wave 2 authored skill lessons — Math · Grade 3 (28 skills).
 *
 * Compiled into `math-g3-lessons-fall-2026.ts` by
 * `scripts/curriculum/k12-9-wave2-lesson-packs.mjs`.
 */
export const lessons = {
  // =========================================================================
  // GEOMETRY (2 skills)
  // =========================================================================

  "ccss.math.3.g.a.1": {
    materials: "geoboards with rubber bands, quadrilateral cards, and a right-angle corner checker",
    teach:
      "Any closed flat figure with four straight sides belongs to the quadrilateral family. Inside that large family sit smaller groups defined by extra rules: rhombuses have four equal sides, rectangles have four square right angles, and squares satisfy both rules at once. Some quadrilaterals, such as a four-sided polygon with side lengths 3 cm, 5 cm, 6 cm, and 8 cm and no right angles, belong to the quadrilateral family without fitting into the rhombus, rectangle, or square groups.",
    guided: {
      prompt:
        "Place a square, a non-square rectangle, and a tilted rhombus side by side on your desk. Which attribute do all three figures share that puts them in the same broad family?",
      choices: [
        "Each figure is a closed shape with exactly 4 straight sides",
        "Each figure has 4 square right-angle corners",
        "Each figure has all 4 sides measuring the exact same length",
      ],
      correct: 0,
      hint: "Count the straight sides on every card and check whether a rectangle always has four equal sides.",
    },
    practice: {
      prompt:
        "Elena sketches a closed four-sided polygon on dot paper with side lengths 4 cm, 7 cm, 5 cm, and 9 cm and zero right angles. Which category accurately describes Elena's drawing?",
      choices: [
        "A rectangle, because every four-sided polygon is a rectangle",
        "A quadrilateral that is neither a rhombus, a rectangle, nor a square",
        "A rhombus, because none of its corners form right angles",
      ],
      correct: 1,
    },
    sort: {
      prompt:
        "Match each four-sided polygon description to the most accurate shape-family classification.",
      pairs: [
        ["4 equal sides and 4 right angles", "Square (also a rectangle and rhombus)"],
        ["4 right angles with opposite sides 3 cm and 7 cm", "Rectangle, not a rhombus"],
        ["4 equal 5 cm sides with slanted non-right angles", "Rhombus, not a rectangle"],
        ["Sides of 2 cm, 5 cm, 6 cm, and 7 cm with no right angles", "Quadrilateral outside those three groups"],
      ],
    },
    check: {
      prompt:
        "A geoboard holds a closed shape with four straight sides: the top edge is 3 units, the bottom edge is 7 units, and the two slanted sides are 4 units and 5 units with no right angles. Why is this shape NOT a rhombus or a rectangle?",
      choices: [
        "Its bottom edge is longer than 5 units",
        "It has fewer than four vertices",
        "Its sides are not all equal in length and it lacks four right angles",
      ],
      correct: 2,
    },
    reteach:
      "Think of quadrilaterals like a family tree with one wide trunk at the top: four straight sides forming a closed path. Check two tests using a ruler and an index card corner. Test 1: Do all four sides match in length? If yes, it enters the rhombus branch. Test 2: Do all four corners match the square corner of the index card? If yes, it enters the rectangle branch. A square passes both tests, while a kite or irregular four-sided polygon passes neither test yet stays a quadrilateral.",
    transfer: {
      setting: "In the architecture studio",
      prompt:
        "A tile designer needs a four-sided accent stone that is NOT a square, NOT a rectangle, and NOT a rhombus. Which stone specification fits the designer's brief?",
      choices: [
        "A closed four-sided stone with sides 4 in, 4 in, 8 in, and 6 in and no right angles",
        "A closed four-sided stone with four 6 in sides and slanted corners",
        "A closed four-sided stone with four square corners and sides 5 in, 9 in, 5 in, and 9 in",
      ],
      correct: 0,
    },
    show: {
      prompt:
        "Which statement about quadrilateral families is always true?",
      choices: [
        "Every rhombus has four right angles like a rectangle",
        "Every square belongs to both the rectangle family and the rhombus family",
        "Every quadrilateral must belong to either the rectangle group or the rhombus group",
      ],
      correct: 1,
      rubric: {
        what: "classifying quadrilaterals by shared attributes and identifying quadrilaterals outside common subgroups",
        notYet:
          "Treats squares, rectangles, and rhombuses as separate shapes without connecting them to the shared four-sided quadrilateral category.",
        partly:
          "Identifies common rectangles, squares, and rhombuses as quadrilaterals, yet hesitates when classifying an irregular quadrilateral or explaining why a square is a rectangle.",
        yes: "Sorts rhombuses, rectangles, and squares into the quadrilateral category by shared attributes and constructs or selects quadrilaterals outside those three subgroups with clear justification.",
      },
    },
  },

  "ccss.math.3.g.a.2": {
    materials: "square grid paper, pattern blocks, paper rectangles, and colored pencils",
    teach:
      "When you partition a flat shape into parts that all have the exact same area, each single part represents a unit fraction of the whole shape. Suppose a 6-unit by 2-unit rectangle has a total area of 12 square units. Whether you slice it into 6 vertical strips of 2 square units each or 6 smaller 2-by-1 blocks, every piece covers 2 square units, so each piece equals 1/6 of the whole rectangle's area.",
    guided: {
      prompt:
        "A circular spinner is divided cleanly into 8 wedges that all cover the exact same amount of space. What unit fraction names the area of 1 single wedge?",
      choices: [
        "1/4 of the spinner's area",
        "1/8 of the spinner's area",
        "8/1 of the spinner's area",
      ],
      correct: 1,
      hint: "Count the total number of equal-area wedges in the whole circle to find the bottom number of the unit fraction.",
    },
    practice: {
      prompt:
        "On grid paper, a 4-by-3 rectangle (12 square units) is partitioned into 4 pieces: two pieces are 1-by-3 strips and two pieces are 3-square L-shapes. Each piece covers 3 square units. What fraction of the whole rectangle is one L-shaped piece?",
      choices: [
        "1/3 of the rectangle, because each piece covers 3 squares",
        "Not a unit fraction, because the pieces have different outlines",
        "1/4 of the rectangle, because all 4 pieces cover equal areas of 3 square units",
      ],
      correct: 2,
    },
    sort: {
      prompt:
        "Match each equal-area partition to the unit fraction that names one part of the whole.",
      pairs: [
        ["A hexagon tiled completely with 6 congruent green triangles", "1/6 of the whole"],
        ["A 16-square grid split into 4 pieces of 4 squares each", "1/4 of the whole"],
        ["A banner cut into 3 strips of equal area", "1/3 of the whole"],
        ["A square divided into 2 matching right triangles", "1/2 of the whole"],
      ],
    },
    check: {
      prompt:
        "Look at a 6-by-2 rectangle (12 square units) split into three sections with areas of 2 square units, 4 square units, and 6 square units. Can each section be named 1/3 of the rectangle?",
      choices: [
        "No, because unit fractions require every part to have the exact same area",
        "Yes, because the rectangle has 3 parts altogether",
        "Yes, because 2 + 4 + 6 adds up to 12 square units",
      ],
      correct: 0,
    },
    reteach:
      "Area fractions care about how many square units each piece covers, not whether the pieces look identical when cut out. Draw a 4-by-4 square on grid paper (16 squares total). Cut it into 4 equal-area pieces so every piece holds exactly 4 squares: 16 ÷ 4 = 4. Because there are 4 equal-area shares making up 1 whole square, each share is 1/4 of the whole area.",
    transfer: {
      setting: "In the school garden",
      prompt:
        "A rectangular raised bed with an area of 18 square feet is divided into 6 herb plots that each cover 3 square feet. What fraction of the entire raised bed does the basil plot occupy?",
      choices: [
        "1/3 of the raised bed",
        "1/6 of the raised bed",
        "1/18 of the raised bed",
      ],
      correct: 1,
    },
    show: {
      prompt:
        "A regular hexagon can be covered exactly by 3 congruent blue rhombuses with no gaps or overlaps. What unit fraction of the hexagon's area is covered by 1 blue rhombus?",
      choices: [
        "1/6 of the hexagon's area",
        "3/1 of the hexagon's area",
        "1/3 of the hexagon's area",
      ],
      correct: 2,
      rubric: {
        what: "partitioning shapes into equal-area parts and naming one part as a unit fraction of the whole",
        notYet:
          "Counts parts without checking whether their areas are equal, or writes the area of one piece as the denominator instead of the number of equal parts.",
        partly:
          "Names unit fractions accurately for congruent slices of circles or rectangles, yet becomes uncertain when equal-area parts have different shapes.",
        yes: "Verifies that all partitioned parts cover equal areas and accurately names one part as the unit fraction 1/b of the whole figure.",
      },
    },
  },

  // =========================================================================
  // MEASUREMENT AND DATA (10 skills)
  // =========================================================================

  "ccss.math.3.md.a.1": {
    materials: "geared analog teaching clock, open time number line strips, and dry-erase markers",
    teach:
      "On an analog clock, each large number stands for 5 minutes and each small tick mark between numbers adds 1 minute. If the hour hand sits between 2 and 3 while the minute hand points 2 tick marks past the 8, count 8 × 5 = 40 minutes plus 2 more to read 2:42. To find when a 35-minute art workshop ends after starting at 2:42, hop along a time number line: add 8 minutes to reach 2:50, add 10 minutes to reach 3:00, and add the remaining 17 minutes to land at 3:17.",
    guided: {
      prompt:
        "The hour hand is between 6 and 7, and the minute hand points 3 tick marks past the 4. What exact time does the clock display?",
      choices: [
        "6:07",
        "7:23",
        "6:23",
      ],
      correct: 2,
      hint: "Multiply the 4 by 5 minutes first, then count 3 single minute marks forward while keeping the hour at 6.",
    },
    practice: {
      prompt:
        "Orchestra rehearsal begins at 10:18 and finishes at 11:05. Use a number line to bridge across 11:00. How many minutes long is the rehearsal?",
      choices: [
        "47 minutes",
        "53 minutes",
        "87 minutes",
      ],
      correct: 0,
    },
    sort: {
      prompt:
        "Match each time scenario to the exact clock time or elapsed duration it produces.",
      pairs: [
        ["Start 1:14, add 29 minutes", "1:43"],
        ["Start 3:44, add 28 minutes", "4:12"],
        ["From 9:35 to 10:19", "44 minutes"],
        ["Hour hand near 9, minute hand 4 ticks past 10", "8:54"],
      ],
    },
    check: {
      prompt:
        "A science experiment ends at 4:12 after running for 28 minutes. Working backward on a time number line, when did the experiment begin?",
      choices: [
        "3:34",
        "3:44",
        "3:56",
      ],
      correct: 1,
    },
    reteach:
      "When an elapsed-time problem crosses an hour mark, never subtract minutes like regular base-ten numbers because 1 hour holds 60 minutes, not 100. Draw an open line and mark the next whole hour as a rest stop. From 10:18 to 11:00 is 42 minutes (2 minutes to 10:20 plus 40 minutes to 11:00). Then hop 5 more minutes to 11:05: 42 + 5 = 47 minutes total.",
    transfer: {
      setting: "At the library workshop",
      prompt:
        "A coding workshop starts at 2:38 and lasts 45 minutes. At what exact time does the workshop wrap up?",
      choices: [
        "3:13",
        "2:83",
        "3:23",
      ],
      correct: 2,
    },
    show: {
      prompt:
        "Liam starts baking bread at 11:27 and pulls the loaf out of the oven at 12:15. How many minutes did the loaf bake?",
      choices: [
        "48 minutes",
        "52 minutes",
        "38 minutes",
      ],
      correct: 0,
      rubric: {
        what: "reading clocks to the nearest minute and solving elapsed-time problems across the hour",
        notYet:
          "Reads the numbered clock position directly as minutes or regroups 100 minutes per hour instead of 60 minutes.",
        partly:
          "Reads times to the exact minute accurately and finds durations within one hour, yet loses track when hopping across an hour boundary.",
        yes: "Reads analog clocks to the nearest minute and accurately adds or subtracts elapsed minutes across hour boundaries using a number line or clock model.",
      },
    },
  },

  "ccss.math.3.md.a.2": {
    materials: "pan balance with gram and kilogram masses, 1-liter graduated pitchers, and water",
    teach:
      "Metric units let us measure mass and liquid volume clearly. A small paper clip has a mass of about 1 gram (g), while a sturdy hardcover dictionary has a mass of about 1 kilogram (kg), which equals 1,000 grams. Liquid volume is measured in liters (L)—one full large reusable water bottle holds about 1 liter. Once quantities share the same unit, we solve one-step stories using addition, subtraction, multiplication, or division, such as 6 jugs × 4 L = 24 L.",
    guided: {
      prompt:
        "You want to estimate the mass of a full school backpack packed with books and a lunchbox. Which measurement is the most reasonable estimate?",
      choices: [
        "4 kilograms",
        "4 grams",
        "4 liters",
      ],
      correct: 0,
      hint: "Compare the backpack to a 1-gram paper clip, a 1-kilogram textbook, and a liquid-volume unit.",
    },
    practice: {
      prompt:
        "A science cart holds 72 kilograms of rock samples packed evenly into 8 identical wooden crates. What is the mass of the rocks in 1 crate?",
      choices: [
        "80 kilograms",
        "9 kilograms",
        "64 kilograms",
      ],
      correct: 1,
    },
    sort: {
      prompt:
        "Match each everyday object or liquid amount to its most sensible metric estimate.",
      pairs: [
        ["One steel paper clip", "About 1 gram"],
        ["A medium pineapple", "About 1 kilogram"],
        ["A large pitcher of lemonade", "About 2 liters"],
        ["A plastic drinking straw", "About 2 grams"],
      ],
    },
    check: {
      prompt:
        "A baker weighs out 650 grams of flour and uses 275 grams to knead pizza dough. How many grams of flour remain in the bowl?",
      choices: [
        "425 grams",
        "385 grams",
        "375 grams",
      ],
      correct: 2,
    },
    reteach:
      "Picture three physical anchors in your mind before choosing a unit or solving a story. Hold a light raisin: that is 1 gram. Lift a heavy pineapple: that is 1 kilogram. Pour from a large sports bottle: that is 1 liter. Next, draw a simple bar diagram for the story—equal bars for multiplying or dividing, and part-part-whole bars for adding or subtracting—keeping the exact same unit label on your answer.",
    transfer: {
      setting: "In the aquarium room",
      prompt:
        "An aquarium keeper refills a turtle habitat by pouring 7 full buckets of water, with 6 liters in every bucket. How many liters of water did the keeper pour?",
      choices: [
        "42 liters",
        "13 liters",
        "36 liters",
      ],
      correct: 0,
    },
    show: {
      prompt:
        "A postal clerk puts two parcels on a digital scale: Parcel A has a mass of 245 grams and Parcel B has a mass of 180 grams. What is the combined mass of both parcels?",
      choices: [
        "325 grams",
        "425 grams",
        "65 grams",
      ],
      correct: 1,
      rubric: {
        what: "estimating mass and liquid volume in grams, kilograms, and liters and solving one-step same-unit problems",
        notYet:
          "Mixes up mass units with liquid volume units or selects an operation that does not match the measurement story.",
        partly:
          "Chooses sensible units for familiar objects, yet needs support choosing between multiplication, division, addition, or subtraction in one-step stories.",
        yes: "Selects reasonable estimates in grams, kilograms, and liters and accurately solves one-step problems across all four operations with matching units.",
      },
    },
  },

  "ccss.math.3.md.b.3": {
    materials: "grid chart paper, symbol sticker tiles, colored bar strips, and data tally sheets",
    teach:
      "When a survey collects large numbers across several categories, a scaled graph keeps the display compact by letting each symbol or grid step stand for more than 1. Always read the key or axis scale first! On a picture graph where 1 star stands for 5 books, 7 stars represent 7 × 5 = 35 books and 4 stars represent 4 × 5 = 20 books. To find how many more, subtract the scaled totals (35 − 20 = 15) or multiply the difference in symbols (3 × 5 = 15).",
    guided: {
      prompt:
        "In a library pictograph, each star symbol equals 5 books read. Science shows 7 stars, Mystery shows 4 stars, and Biographies shows 3 stars. How many more Science books than Mystery books were read?",
      choices: [
        "3 more books",
        "15 more books",
        "20 more books",
      ],
      correct: 1,
      hint: "Remember that every single star stands for 5 books, not 1 book, before you compare the two categories.",
    },
    practice: {
      prompt:
        "A bar graph scaled by 4s displays votes for a hallway mural: Ocean = 24, Forest = 16, Space = 28, and Desert = 12. How many more votes did Ocean and Desert earn combined than Space alone?",
      choices: [
        "4 more votes",
        "12 more votes",
        "8 more votes",
      ],
      correct: 2,
    },
    sort: {
      prompt:
        "On a park survey pictograph where 1 leaf symbol stands for 6 trees, match each tree count to the symbols needed.",
      pairs: [
        ["42 oak trees", "7 full leaf symbols"],
        ["30 maple trees", "5 full leaf symbols"],
        ["21 birch trees", "3 full leaf symbols and 1 half-leaf symbol"],
        ["18 pine trees", "3 full leaf symbols"],
      ],
    },
    check: {
      prompt:
        "A student builds a picture graph where 1 leaf icon represents 6 planted trees. How many full leaf icons must the student draw to show 48 cedar trees?",
      choices: [
        "8 full leaf icons",
        "6 full leaf icons",
        "42 full leaf icons",
      ],
      correct: 0,
    },
    reteach:
      "Before answering any question from a graph, write the actual scaled number right beside each bar or row of symbols so you never forget the scale. If 1 box icon equals 10 cans, a half-box icon equals half of 10, which is 5 cans. For two-step questions, label Step 1 (combining two categories) and Step 2 (finding the difference) on scratch paper before choosing your answer.",
    transfer: {
      setting: "During the food drive",
      prompt:
        "A food-drive pictograph uses 1 box icon for 10 cans and a half-box for 5 cans. Grade 3 shows 4 full boxes and 1 half-box, Grade 4 shows 6 full boxes, and Grade 5 shows 3 full boxes. How many more cans did Grade 3 and Grade 5 collect together than Grade 4?",
      choices: [
        "5 more cans",
        "15 more cans",
        "25 more cans",
      ],
      correct: 1,
    },
    show: {
      prompt:
        "A ticket-sales bar graph uses a scale of 5 tickets per grid line: Morning = 35, Afternoon = 50, and Evening = 40. How many fewer tickets were sold in the Morning than in the Afternoon and Evening combined?",
      choices: [
        "15 fewer tickets",
        "45 fewer tickets",
        "55 fewer tickets",
      ],
      correct: 2,
      rubric: {
        what: "interpreting and building scaled picture and bar graphs to solve one- and two-step comparison problems",
        notYet:
          "Counts each symbol or grid square as 1 without applying the scale, or stops after completing only the first step of a two-step comparison.",
        partly:
          "Reads individual scaled bars and solves one-step differences accurately, yet needs a cue to combine categories before subtracting in two-step questions.",
        yes: "Applies non-unit scales (including half-symbols) to construct or read graphs and accurately solves both one- and two-step comparison problems.",
      },
    },
  },

  "ccss.math.3.md.b.4": {
    materials: "inch rulers marked in halves and fourths, assorted paper strips, and blank line-plot templates",
    teach:
      "Look closely between any two whole numbers on an inch ruler: four equal spaces divide every inch into fourths, marked at 1/4, 2/4 (which equals 1/2), 3/4, and the next whole inch. Always line up one end of the object with the 0 mark before reading the endpoint. Once you gather several lengths, draw a horizontal number line scaled in fourths or halves and stack one X directly above each recorded measurement to build a clear line plot.",
    guided: {
      prompt:
        "You align one end of a brass key with the 0 mark on an inch ruler. The other end reaches 3 quarter-inch marks past the 4-inch line. How long is the key?",
      choices: [
        "4 1/2 inches",
        "4 1/4 inches",
        "4 3/4 inches",
      ],
      correct: 2,
      hint: "Count each quarter-inch space past 4: 4 1/4, 4 2/4, and one more quarter inch.",
    },
    practice: {
      prompt:
        "Seven pinecones have lengths in inches of 1 1/2, 1 3/4, 2, 1 3/4, 2 1/4, 1 3/4, and 2. When plotted on a quarter-inch line plot, which length has the tallest stack of 3 X marks?",
      choices: [
        "1 3/4 inches",
        "2 inches",
        "1 1/2 inches",
      ],
      correct: 0,
    },
    sort: {
      prompt:
        "Match each ruler position starting from 0 to its exact measurement in inches.",
      pairs: [
        ["2 quarter-inch spaces past 5", "5 1/2 inches (or 5 2/4 inches)"],
        ["1 quarter-inch space past 3", "3 1/4 inches"],
        ["3 quarter-inch spaces past 2", "2 3/4 inches"],
        ["4 quarter-inch spaces past 4", "5 inches"],
      ],
    },
    check: {
      prompt:
        "A wooden dowel starts at 0 on a ruler and ends 2 quarter-inch marks past the 5-inch line. Which statement accurately names its length?",
      choices: [
        "5 1/4 inches, because the mark is halfway between 5 and 5 1/2",
        "5 2/4 inches, which is equivalent to 5 1/2 inches",
        "5 3/4 inches, because two spaces sit before 6",
      ],
      correct: 1,
    },
    reteach:
      "Trace the four jumps between 2 inches and 3 inches on your ruler with a pencil tip: 2 1/4, 2 2/4 (the taller 1/2 mark right in the middle), 2 3/4, and 3. When plotting data on a line plot, include every tick mark in order from the shortest value to the longest value—even a mark that gets zero Xs—so the spacing stays true to a number line.",
    transfer: {
      setting: "In the botany lab",
      prompt:
        "A quarter-inch line plot displays maple leaf lengths from 3 inches to 4 inches: two Xs at 3 1/4, four Xs at 3 1/2, three Xs at 3 3/4, and one X at 4. How many leaves measured 3 3/4 inches or longer?",
      choices: [
        "3 leaves",
        "7 leaves",
        "4 leaves",
      ],
      correct: 2,
    },
    show: {
      prompt:
        "A student records six ribbon scraps in inches: 2 1/4, 2 3/4, 2 1/2, 2 1/4, 3, and 2 1/2. How should the student set up the line plot?",
      choices: [
        "Mark fourths from 2 to 3, placing two Xs above 2 1/4, two above 2 1/2, one above 2 3/4, and one above 3",
        "Mark only whole inches 2 and 3, placing three Xs above 2 and three Xs above 3",
        "Mark halves from 2 to 3, skipping the 2 1/4 and 2 3/4 measurements completely",
      ],
      correct: 0,
      rubric: {
        what: "measuring lengths to the nearest half or quarter inch and displaying data on a properly scaled line plot",
        notYet:
          "Reads ruler marks as whole numbers or tenths, or omits fractional ticks when setting up the line plot scale.",
        partly:
          "Measures to the nearest half inch reliably, yet confuses 1/4 and 3/4 marks or miscounts stacked Xs on a line plot.",
        yes: "Measures objects accurately to the nearest half and quarter inch and represents the full data set on an evenly scaled line plot.",
      },
    },
  },

  "ccss.math.3.md.c.5": {
    materials: "1-inch square plastic tiles, cardstock rectangles, and a ruler",
    teach:
      "Area measures how much flat surface sits inside a closed two-dimensional figure, unlike perimeter, which measures only the outline around the border. To measure area precisely, we choose a unit square—a square whose sides each measure 1 unit long—and tile the interior completely with copies of it. Those unit squares must fit edge to edge with zero gaps and zero overlaps; if 15 unit squares cover the figure cleanly, its area is 15 square units.",
    guided: {
      prompt:
        "Maya covers a rectangular coaster completely with 12 identical unit squares, leaving no empty spaces and stacking no tiles on top of one another. What is the area of the coaster?",
      choices: [
        "12 square units",
        "12 units around the border",
        "6 square units",
      ],
      correct: 0,
      hint: "Count how many non-overlapping unit squares cover the inside surface of the coaster.",
    },
    practice: {
      prompt:
        "Noah lays 1-inch square tiles across a rectangular bookmark, leaving small blank strips between the tiles so he uses only 9 tiles instead of 12. Why does his count of 9 NOT accurately measure the bookmark's area?",
      choices: [
        "Area can only be measured with circular counters instead of squares",
        "Leaving gaps leaves part of the flat surface uncovered, making the area count too small",
        "Bookmarks must always have an even number of tiles",
      ],
      correct: 1,
    },
    sort: {
      prompt:
        "Match each classroom measurement task to whether it measures area or perimeter.",
      pairs: [
        ["Covering a desktop completely with square sticky notes", "Measuring area"],
        ["Finding how much turf covers a rectangular field", "Measuring area"],
        ["Taping ribbon all the way around the outside edge of a poster", "Measuring perimeter"],
        ["Measuring fencing needed to enclose a vegetable garden", "Measuring perimeter"],
      ],
    },
    check: {
      prompt:
        "Which tiling setup accurately measures the area of a flat greeting card?",
      choices: [
        "Placing 1-inch tiles around the outer border only while leaving the middle empty",
        "Covering the card with overlapping square tiles stacked along the edges",
        "Covering the entire card with identical unit squares touching edge to edge with no gaps or overlaps",
      ],
      correct: 2,
    },
    reteach:
      "Run your open palm flat across the entire top of a book cover: the flat surface your palm sweeps over is the area. Now trace just one fingertip around the outer edge: that border is the perimeter. When measuring area with unit squares, imagine laying bathroom floor tiles—every gap leaves bare floor uncounted, and every overlap counts the same piece of floor twice.",
    transfer: {
      setting: "In the art studio",
      prompt:
        "Two students tile identical mosaic boards with 1-inch square tiles. Devon packs 20 tiles tightly with no gaps or overlaps, while Leo overlaps several tiles and fits 24 tiles on the same board. Whose measurement reports the true area of the board?",
      choices: [
        "Devon's 20 square inches, because overlapping tiles double-count surface space",
        "Leo's 24 square inches, because fitting more tiles gives a closer measure",
        "Neither measurement, because mosaic boards cannot be tiled with squares",
      ],
      correct: 0,
    },
    show: {
      prompt:
        "A unit square has side length 1 unit. If a flat polygon is covered cleanly by 19 copies of that unit square with no gaps and no overlaps, what is its area?",
      choices: [
        "19 linear units",
        "19 square units",
        "38 square units",
      ],
      correct: 1,
      rubric: {
        what: "defining area as flat surface covered by non-overlapping unit squares with no gaps",
        notYet:
          "Confuses area with border distance or accepts tilings that contain gaps or overlapping tiles as accurate area counts.",
        partly:
          "Identifies area as the inside space of a shape, yet forgets to name square units or overlooks small gaps when tiling.",
        yes: "Explains area as the amount of flat surface inside a figure covered by unit squares without gaps or overlaps and states the total in square units.",
      },
    },
  },

  "ccss.math.3.md.c.6": {
    materials: "centimeter grid paper, inch grid paper, 1-foot square floor templates, and colored dot stickers",
    teach:
      "You can measure the area of any figure drawn on a grid by counting every unit square inside it and reporting the matching square unit, such as square centimeters, square inches, square feet, or square meters. For larger or irregular figures, avoid skipping or double-counting squares by marking each square row by row and writing each row's subtotal in the margin. For instance, rows of 4, 6, and 4 centimeter squares add up to 4 + 6 + 4 = 14 square centimeters.",
    guided: {
      prompt:
        "A stepped pattern on centimeter grid paper has 3 rows of 1-cm squares: the top row holds 4 squares, the middle row holds 6 squares, and the bottom row holds 4 squares. What is the area of the figure?",
      choices: [
        "12 square centimeters",
        "14 square centimeters",
        "16 square centimeters",
      ],
      correct: 1,
      hint: "Add the row counts one step at a time: 4 + 6 first, then add the bottom row of 4.",
    },
    practice: {
      prompt:
        "A hallway entry mat is sketched on 1-foot square grid paper. Row 1 covers 5 squares, Row 2 covers 5 squares, Row 3 covers 3 squares, and Row 4 covers 3 squares. What is the mat's area?",
      choices: [
        "14 square feet",
        "18 square feet",
        "16 square feet",
      ],
      correct: 2,
    },
    sort: {
      prompt:
        "Match each grid figure and unit square size to its exact area with the correct square unit.",
      pairs: [
        ["1-cm grid figure covering 19 squares", "19 square centimeters"],
        ["1-in grid figure covering 23 squares", "23 square inches"],
        ["1-ft floor plan covering 30 squares", "30 square feet"],
        ["1-m garden sketch covering 15 squares", "15 square meters"],
      ],
    },
    check: {
      prompt:
        "A paper mosaic covers 23 squares on inch grid paper, where each grid square is 1 inch wide by 1 inch tall. How should you record its area?",
      choices: [
        "23 square inches",
        "23 linear inches",
        "23 square meters",
      ],
      correct: 0,
    },
    reteach:
      "When counting squares inside an uneven grid shape, tap a light checkmark inside each square across the top row and write that row's number beside it. Move down one row at a time until every square has one checkmark. Finally, add your row numbers together and attach the word 'square' before the unit name—square cm, square in, square ft, or square m—so the measurement clearly names flat space.",
    transfer: {
      setting: "On the playground blacktop",
      prompt:
        "Students chalk a hopscotch plaza made of 1-meter squares: 4 complete rows of 6 squares plus 2 extra landing squares at the front. What is the total area of the chalk plaza?",
      choices: [
        "24 square meters",
        "26 square meters",
        "28 square meters",
      ],
      correct: 1,
    },
    show: {
      prompt:
        "A banner outline on centimeter grid paper has 4 rows of 1-cm squares: Row 1 has 2 squares, Row 2 has 4 squares, Row 3 has 6 squares, and Row 4 has 6 squares. What is the banner's total area?",
      choices: [
        "16 square centimeters",
        "20 square centimeters",
        "18 square centimeters",
      ],
      correct: 2,
      rubric: {
        what: "counting unit squares systematically and reporting area with accurate square units",
        notYet:
          "Loses track when counting squares in multi-row shapes or reports linear units instead of square units.",
        partly:
          "Counts rectangular grids accurately, yet skips or double-counts squares in stepped shapes or occasionally omits the word 'square' in the unit.",
        yes: "Uses a systematic row-by-row or marking strategy to count unit squares accurately in regular and irregular grid figures and reports the correct square unit.",
      },
    },
  },

  "ccss.math.3.md.c.7a": {
    materials: "square color tiles, inch grid paper, and wooden rulers",
    teach:
      "When you tile a rectangle whose sides are whole numbers, the unit squares automatically line up into equal rows and columns like a neat multiplication array. Take a 4-cm by 6-cm rectangle: tiling it produces 4 rows with 6 square centimeters in every row. Counting row by row gives 6 + 6 + 6 + 6 = 24 square centimeters—the exact same total you get by multiplying the side lengths, 4 × 6 = 24.",
    guided: {
      prompt:
        "A postcard measures 5 inches tall and 7 inches wide. If you cover it completely with 1-inch square tiles, how many tiles fill the postcard?",
      choices: [
        "12 square inches",
        "24 square inches",
        "35 square inches",
      ],
      correct: 2,
      hint: "Picture 5 equal rows with 7 inch tiles in each row, then multiply 5 × 7.",
    },
    practice: {
      prompt:
        "A classroom reading rug is 6 feet wide and 8 feet long. What is the area of the rug?",
      choices: [
        "48 square feet",
        "28 square feet",
        "14 square feet",
      ],
      correct: 0,
    },
    sort: {
      prompt:
        "Match each tiled rectangle's side lengths to the equal-rows multiplication and area it creates.",
      pairs: [
        ["3 cm by 9 cm rectangle", "3 rows of 9 = 27 square centimeters"],
        ["4 in by 8 in rectangle", "4 rows of 8 = 32 square inches"],
        ["5 ft by 6 ft rectangle", "5 rows of 6 = 30 square feet"],
        ["7 m by 3 m rectangle", "7 rows of 3 = 21 square meters"],
      ],
    },
    check: {
      prompt:
        "Why does multiplying 3 × 9 give the exact same area as counting every single 1-cm square inside a 3 cm by 9 cm rectangle?",
      choices: [
        "Because 3 and 9 are both odd numbers",
        "Because the tiles form 3 equal rows with 9 square centimeters in each row",
        "Because adding 3 + 9 + 3 + 9 equals 27",
      ],
      correct: 1,
    },
    reteach:
      "Build a small 3-by-5 rectangle using square tiles. Slide your finger across the top row and count 5 tiles. Slide across the second row for 5 more (10), and the third row for 5 more (15). Every row has the exact same length as the bottom side, and the number of rows matches the height. That is why rows × columns counts every single square once without needing to count one by one.",
    transfer: {
      setting: "In the community garden",
      prompt:
        "Volunteers mark out a rectangular pumpkin patch that measures 4 meters wide and 9 meters long. How many 1-meter square plots fit inside the patch?",
      choices: [
        "26 square meters",
        "13 square meters",
        "36 square meters",
      ],
      correct: 2,
    },
    show: {
      prompt:
        "A hallway bulletin board is 7 feet long and 4 feet tall. How much display paper is needed to cover the board completely without gaps or overlaps?",
      choices: [
        "28 square feet",
        "22 square feet",
        "11 square feet",
      ],
      correct: 0,
      rubric: {
        what: "connecting tiled unit-square arrays in rectangles to multiplying whole-number side lengths",
        notYet:
          "Adds the two side lengths or computes the perimeter instead of multiplying rows by columns to find rectangular area.",
        partly:
          "Finds rectangular area by counting tiles accurately, yet needs prompting to link the rows and columns to a multiplication equation.",
        yes: "Explains why tiling a rectangle creates equal rows of unit squares and accurately multiplies whole-number side lengths to find area.",
      },
    },
  },

  "ccss.math.3.md.c.7c": {
    materials: "two-color square tiles, grid paper, and colored highlighters",
    teach:
      "A large rectangle can always be sliced straight across one side into two smaller rectangles whose areas add up to the whole. Look at a 6-by-8 rectangle: split the side of 8 into two friendly pieces, 5 and 3. The left rectangle has area 6 × 5 = 30 square units and the right rectangle has area 6 × 3 = 18 square units. Adding both parts gives 30 + 18 = 48 square units, showing the distributive property: 6 × (5 + 3) = (6 × 5) + (6 × 3).",
    guided: {
      prompt:
        "A 4-by-7 tiled rectangle has its side of 7 split into 5 units and 2 units. What are the two smaller areas and the total area?",
      choices: [
        "(4 × 5) + (4 × 2) = 20 + 8 = 28 square units",
        "(4 × 5) + (4 × 2) = 9 + 6 = 15 square units",
        "(4 × 7) + (5 × 2) = 28 + 10 = 38 square units",
      ],
      correct: 0,
      hint: "Both smaller rectangles keep the same height of 4, so multiply 4 by 5 and 4 by 2, then add.",
    },
    practice: {
      prompt:
        "To find the area of a 7-by-9 rectangle, you draw one vertical cut that splits the width of 9 into 5 and 4. Which equation accurately uses the two smaller rectangles?",
      choices: [
        "(7 + 5) × (7 + 4) = 132",
        "(7 × 5) + (7 × 4) = 63",
        "(7 × 5) + 4 = 39",
      ],
      correct: 1,
    },
    sort: {
      prompt:
        "Match each full rectangle product to the split-area model that equals the exact same area.",
      pairs: [
        ["6 × 8 rectangle (split 8 into 5 + 3)", "(6 × 5) + (6 × 3) = 48"],
        ["7 × 6 rectangle (split 6 into 5 + 1)", "(7 × 5) + (7 × 1) = 42"],
        ["9 × 7 rectangle (split 7 into 4 + 3)", "(9 × 4) + (9 × 3) = 63"],
        ["8 × 9 rectangle (split 9 into 5 + 4)", "(8 × 5) + (8 × 4) = 72"],
      ],
    },
    check: {
      prompt:
        "A grid rectangle of height 8 units is cut vertically into two adjoining rectangles: one has area 8 × 4 = 32 and the other has area 8 × 3 = 24. What are the dimensions and total area of the uncut rectangle?",
      choices: [
        "8 by 12 with area 96 square units",
        "16 by 7 with area 112 square units",
        "8 by 7 with area 56 square units",
      ],
      correct: 2,
    },
    reteach:
      "Lay a pencil straight down on a 7-by-8 grid rectangle to divide the 8 columns into 5 blue columns and 3 yellow columns. Notice that you did NOT add or remove a single square! The blue part holds 7 rows of 5 (35 squares) and the yellow part holds 7 rows of 3 (21 squares). Put them back together: 35 + 21 = 56 squares. Splitting one side turns a larger product into two friendly facts you already know.",
    transfer: {
      setting: "In the hallway renovation",
      prompt:
        "A custodian tiles a 6-foot by 12-foot hallway entrance by splitting the 12-foot length into a 10-foot section and a 2-foot section. What total area do the two sections cover?",
      choices: [
        "72 square feet, from (6 × 10) + (6 × 2)",
        "62 square feet, from (6 × 10) + 2",
        "18 square feet, from 6 + 10 + 2",
      ],
      correct: 0,
    },
    show: {
      prompt:
        "An 8-meter by 6-meter garden bed is partitioned along the 6-meter side into a 4-meter vegetable strip and a 2-meter flower strip. Which calculation accurately finds the total area?",
      choices: [
        "(8 × 4) + 2 = 34 square meters",
        "(8 × 4) + (8 × 2) = 48 square meters",
        "(4 × 2) + 8 = 16 square meters",
      ],
      correct: 1,
      rubric: {
        what: "using split-rectangle area models to represent and compute products with the distributive property",
        notYet:
          "Forgets to multiply the second split piece by the shared side length or adds the side lengths instead of the partial areas.",
        partly:
          "Draws a valid split on a grid rectangle, yet makes an arithmetic slip when adding the two partial products.",
        yes: "Partitions one side of a rectangle into b + c, computes a × b and a × c accurately, and adds both areas to equal a × (b + c).",
      },
    },
  },

  "ccss.math.3.md.c.7d": {
    materials: "centimeter grid paper, colored pencils, scissors, and rectilinear floor-plan cards",
    teach:
      "Rectilinear figures like L-shapes and T-shapes have only right-angle corners, so you can cut them along straight lines into non-overlapping rectangles. Consider an L-shaped room whose left wall is 6 m, bottom wall is 8 m, top wall is 3 m, and right wall is 2 m. A vertical cut separates a left rectangle (3 m × 6 m = 18 sq m) and a right rectangle whose width is 8 − 3 = 5 m (5 m × 2 m = 10 sq m). Adding both areas gives 18 + 10 = 28 square meters.",
    guided: {
      prompt:
        "An L-shaped entryway mat is cut cleanly into two non-overlapping rectangles: a top piece measuring 4 feet by 3 feet and a bottom piece measuring 7 feet by 2 feet. What is the mat's total area?",
      choices: [
        "16 square feet",
        "26 square feet",
        "32 square feet",
      ],
      correct: 1,
      hint: "Find each rectangle's area separately (4 × 3 and 7 × 2), then add those two areas together.",
    },
    practice: {
      prompt:
        "An L-shaped reading nook has an outer left wall of 7 m, an outer bottom wall of 9 m, a top wall of 4 m, and an outer right wall of 3 m. Cut it into two non-overlapping rectangles. What is the total floor area?",
      choices: [
        "63 square meters",
        "39 square meters",
        "43 square meters",
      ],
      correct: 2,
    },
    sort: {
      prompt:
        "Match each pair of non-overlapping rectangles that form a rectilinear figure to its exact total area.",
      pairs: [
        ["5 ft × 4 ft rectangle plus 6 ft × 2 ft rectangle", "32 square feet"],
        ["8 cm × 3 cm rectangle plus 4 cm × 4 cm rectangle", "40 square centimeters"],
        ["10 in × 3 in rectangle plus 4 in × 5 in rectangle", "50 square inches"],
        ["6 m × 3 m rectangle plus 5 m × 2 m rectangle", "28 square meters"],
      ],
    },
    check: {
      prompt:
        "A T-shaped science fair header is built from two non-overlapping rectangles: a top crossbar 10 inches wide by 3 inches tall, and a stem beneath it 4 inches wide by 5 inches tall. What is the total area of the header?",
      choices: [
        "50 square inches",
        "39 square inches",
        "22 square inches",
      ],
      correct: 0,
    },
    reteach:
      "Always check that your cut creates rectangles that never overlap, and label EVERY side of each new rectangle before multiplying! In an L-shape with total width 9 m and top width 4 m, the remaining bottom-right piece is NOT 9 m wide if you made a vertical cut—it is 9 − 4 = 5 m wide! You can check your work by trying a horizontal cut instead; both cuts must produce the exact same total area.",
    transfer: {
      setting: "On the community patio",
      prompt:
        "An L-shaped stone patio has an outer left edge of 6 feet, an outer bottom edge of 10 feet, a top edge of 4 feet, and an outer right edge of 2 feet. How many square feet of stone tile cover the patio?",
      choices: [
        "44 square feet",
        "36 square feet",
        "60 square feet",
      ],
      correct: 1,
    },
    show: {
      prompt:
        "An L-shaped craft station has a left wall of 8 feet, a bottom wall of 7 feet, a top wall of 3 feet, and a right wall of 4 feet. What is the total floor area of the craft station?",
      choices: [
        "56 square feet",
        "36 square feet",
        "40 square feet",
      ],
      correct: 2,
      rubric: {
        what: "decomposing rectilinear figures into non-overlapping rectangles and summing their areas",
        notYet:
          "Multiplies the two largest outer dimensions as if the L-shape were a complete rectangle, or double-counts the corner region.",
        partly:
          "Splits the figure cleanly into rectangles, yet uses an unadjusted full outer edge instead of subtracting to find a missing inner dimension.",
        yes: "Decomposes rectilinear shapes into non-overlapping rectangles, determines missing side lengths accurately, and sums the partial areas.",
      },
    },
  },

  "ccss.math.3.md.d.8": {
    materials: "geoboards, inch grid paper, string loops of fixed length, and rulers",
    teach:
      "Perimeter is the total distance around the outside of a polygon, found by adding every side length in linear units. If a five-sided sign has sides 4, 5, 6, 5, and 4 cm, its perimeter is 24 cm; when one side is missing, subtract the known sides from the perimeter. Surprisingly, rectangles with the exact same perimeter can enclose very different areas: a 5-by-3 rectangle and a 6-by-2 rectangle both have perimeter 16 units, yet their areas are 15 square units and 12 square units.",
    guided: {
      prompt:
        "A triangular pennant has a total perimeter of 29 centimeters. Two of its sides measure 9 centimeters and 12 centimeters. What is the length of the third side?",
      choices: [
        "21 centimeters",
        "17 centimeters",
        "8 centimeters",
      ],
      correct: 2,
      hint: "Add the two known sides (9 + 12) first, then subtract that sum from the total perimeter of 29.",
    },
    practice: {
      prompt:
        "A rectangular tabletop has a perimeter of 26 feet, and its two long sides each measure 8 feet. What is the width of one short side?",
      choices: [
        "5 feet",
        "10 feet",
        "18 feet",
      ],
      correct: 0,
    },
    sort: {
      prompt:
        "Match each rectangle to its exact perimeter and area pair.",
      pairs: [
        ["5 m by 5 m square", "Perimeter 20 m, Area 25 sq m"],
        ["8 m by 2 m rectangle", "Perimeter 20 m, Area 16 sq m"],
        ["4 m by 6 m rectangle", "Perimeter 20 m, Area 24 sq m"],
        ["3 m by 8 m rectangle", "Perimeter 22 m, Area 24 sq m"],
      ],
    },
    check: {
      prompt:
        "Two gardens each use 20 meters of border edging: Garden A is a 5 m by 5 m square and Garden B is an 8 m by 2 m rectangle. How do their areas compare?",
      choices: [
        "Both gardens cover 20 square meters because their perimeters match",
        "Garden A covers 25 square meters while Garden B covers 16 square meters",
        "Garden B covers more space because 8 meters is longer than 5 meters",
      ],
      correct: 1,
    },
    reteach:
      "Tie a 24-unit loop of string around pegs on a geoboard. First stretch it into a tall, skinny 10-by-2 rectangle: perimeter stays 10 + 2 + 10 + 2 = 24 units, and only 20 square units fit inside. Now reshape the exact same string into a 6-by-6 square: perimeter is still 24 units, yet 36 square units fit inside! The closer a rectangle gets to a square, the more area the same perimeter can hold.",
    transfer: {
      setting: "In the backyard pen",
      prompt:
        "You have exactly 24 feet of wire fencing to build a rectangular rabbit pen. Which dimensions use all 24 feet of fence AND give the rabbits the largest floor area?",
      choices: [
        "10 feet by 2 feet (20 square feet)",
        "9 feet by 3 feet (27 square feet)",
        "6 feet by 6 feet (36 square feet)",
      ],
      correct: 2,
    },
    show: {
      prompt:
        "A four-sided garden border has a total perimeter of 38 meters. Three of its sides measure 11 meters, 8 meters, and 12 meters. How long is the fourth side?",
      choices: [
        "7 meters",
        "17 meters",
        "31 meters",
      ],
      correct: 0,
      rubric: {
        what: "finding polygon perimeters, determining unknown side lengths, and comparing equal-perimeter rectangles with different areas",
        notYet:
          "Adds only two adjacent sides of a rectangle for perimeter or assumes shapes with equal perimeters must have equal areas.",
        partly:
          "Finds total perimeter when all sides are given, yet subtracts only one known side length when finding the missing width of a rectangle.",
        yes: "Accurately computes perimeters, solves for missing side lengths, and demonstrates how equal-perimeter rectangles can enclose different areas.",
      },
    },
  },

  // =========================================================================
  // NUMBER AND OPERATIONS IN BASE TEN (2 skills)
  // =========================================================================

  "ccss.math.3.nbt.a.2": {
    materials: "base-ten blocks (hundreds flats, tens rods, ones cubes), place-value charts, and open number lines",
    teach:
      "Place-value strategies make adding and subtracting within 1,000 dependable and clear. For 368 + 257, add by place: 8 + 7 = 15 (compose 1 ten, leave 5 ones), 60 + 50 + 10 = 120 (compose 1 hundred, leave 2 tens), and 300 + 200 + 100 = 600, totaling 625. For 504 − 268, decompose 504 into 4 hundreds, 9 tens, and 14 ones so every column subtracts smoothly: 14 − 8 = 6, 90 − 60 = 30, and 400 − 200 = 200, leaving 236—and check with addition: 236 + 268 = 504.",
    guided: {
      prompt:
        "Find the sum of 476 + 248 by combining ones, tens, and hundreds with regrouping.",
      choices: [
        "724",
        "614",
        "714",
      ],
      correct: 0,
      hint: "Add 6 + 8 = 14 to compose 1 new ten, then add 7 + 4 + 1 = 12 tens to compose 1 new hundred.",
    },
    practice: {
      prompt:
        "Compute 632 − 275 using place-value decomposition, then verify your difference by adding back.",
      choices: [
        "443",
        "357",
        "367",
      ],
      correct: 1,
    },
    sort: {
      prompt:
        "Match each three-digit addition or subtraction expression to its exact result.",
      pairs: [
        ["389 + 246", "635"],
        ["700 − 264", "436"],
        ["548 − 179", "369"],
        ["467 + 358", "825"],
      ],
    },
    check: {
      prompt:
        "To subtract 503 − 146, Maya unbundles 1 hundred into 10 tens and then unbundles 1 of those tens into 10 ones. How is 503 regrouped right before she subtracts?",
      choices: [
        "4 hundreds, 10 tens, and 13 ones",
        "5 hundreds, 9 tens, and 13 ones",
        "4 hundreds, 9 tens, and 13 ones",
      ],
      correct: 2,
    },
    reteach:
      "When subtracting across a zero like 600 − 247, try two friendly checks. First, think of 600 as 599 + 1: subtract 599 − 247 = 352 with zero borrowing, then add back the 1 to get 353! Or hop up on an open number line from 247 to 600: +3 to 250, +50 to 300, and +300 to 600 gives 3 + 50 + 300 = 353. Both routes confirm the exact same answer.",
    transfer: {
      setting: "At the book drive",
      prompt:
        "Third graders collected 485 paperback books in October and 369 books in November. How many books did they collect across both months?",
      choices: [
        "854 books",
        "744 books",
        "844 books",
      ],
      correct: 0,
    },
    show: {
      prompt:
        "A community auditorium holds 810 seats, and 547 seats are already reserved for Friday's concert. How many open seats remain?",
      choices: [
        "337 open seats",
        "263 open seats",
        "273 open seats",
      ],
      correct: 1,
      rubric: {
        what: "adding and subtracting within 1000 using place-value regrouping and inverse checking",
        notYet:
          "Subtracts the smaller digit from the larger digit in each column regardless of position, or drops regrouped tens and hundreds.",
        partly:
          "Regroups accurately across a single place value, yet loses track when decomposing across a zero in the tens place.",
        yes: "Accurately adds and subtracts three-digit numbers within 1,000, explains composed or decomposed place values clearly, and checks results with the inverse operation.",
      },
    },
  },

  "ccss.math.3.nbt.a.3": {
    materials: "base-ten tens rods, hundreds flats, and place-value multiplication cards",
    teach:
      "Multiplying a one-digit number by a multiple of 10 uses the same basic facts you know, counted in tens! Take 4 × 60: think of 60 as 6 tens, so 4 groups of 6 tens make 24 tens, and 24 tens equal 240. Watch carefully when a basic fact already ends in zero, such as 5 × 40: 5 groups of 4 tens make 20 tens, which equals 200—understanding tens keeps every place value accurate.",
    guided: {
      prompt:
        "Use tens reasoning to solve 6 × 70. Think of 70 as 7 tens before writing the standard number.",
      choices: [
        "42",
        "420",
        "490",
      ],
      correct: 1,
      hint: "Find 6 × 7 first to get the number of tens, then convert that many tens into standard form.",
    },
    practice: {
      prompt:
        "What is the product of 8 × 50 when you multiply 8 groups of 5 tens?",
      choices: [
        "450",
        "40",
        "400",
      ],
      correct: 2,
    },
    sort: {
      prompt:
        "Match each multiplication by a multiple of 10 to its tens description and product.",
      pairs: [
        ["3 × 80", "24 tens = 240"],
        ["7 × 50", "35 tens = 350"],
        ["6 × 90", "54 tens = 540"],
        ["4 × 70", "28 tens = 280"],
      ],
    },
    check: {
      prompt:
        "Which place-value explanation accurately proves why 9 × 30 = 270?",
      choices: [
        "9 groups of 3 tens make 27 tens, and 27 tens equal 270",
        "9 + 30 equals 39, and multiplying by 7 gives 270",
        "9 groups of 3 ones make 27, which equals 270",
      ],
      correct: 0,
    },
    reteach:
      "Set out 4 clusters on your desk, placing 6 base-ten tens rods in each cluster to model 4 × 60. Count the rods by sixes: 6, 12, 18, 24 tens rods! Now trade every 10 rods for 1 hundred flat: 20 rods become 2 hundreds flats (200), leaving 4 tens rods (40). Putting them together shows 240 right in front of you.",
    transfer: {
      setting: "In the art supply closet",
      prompt:
        "An art teacher unpacks 7 identical boxes of colored pencils, with 40 pencils inside every box. How many colored pencils are there altogether?",
      choices: [
        "240 pencils",
        "280 pencils",
        "320 pencils",
      ],
      correct: 1,
    },
    show: {
      prompt:
        "A school supply warehouse ships 9 cartons, and each carton holds 80 spiral notebooks. How many notebooks are in the shipment?",
      choices: [
        "640 notebooks",
        "72 notebooks",
        "720 notebooks",
      ],
      correct: 2,
      rubric: {
        what: "multiplying one-digit numbers by multiples of 10 from 10 to 90 using place-value reasoning",
        notYet:
          "Writes the one-digit basic fact without converting tens into standard form, or adds the two factors instead of multiplying.",
        partly:
          "Computes products like 3 × 70 accurately, yet drops a zero on facts whose basic product ends in zero, such as 8 × 50 = 40.",
        yes: "Reasons cleanly in groups of ten to compute products of one-digit numbers and multiples of 10 from 10 to 90, including facts ending in zero.",
      },
    },
  },

  // =========================================================================
  // NUMBER AND OPERATIONS — FRACTIONS (6 skills; denominators 2, 3, 4, 6, 8)
  // =========================================================================

  "ccss.math.3.nf.a.1": {
    materials: "fraction strips (halves, thirds, fourths, sixths, eighths) and shaded area cards",
    teach:
      "A unit fraction 1/b names exactly 1 part when one whole is partitioned into b equal parts. For example, splitting a paper strip into 6 equal sections creates unit fractions of size 1/6. When you shade 4 of those equal sections, you build the fraction 4/6 by repeating four copies of 1/6. The bottom number (denominator) tells how many equal parts make 1 whole, and the top number (numerator) counts how many parts of that size you have.",
    guided: {
      prompt:
        "A fraction bar is divided into 8 equal parts, and 5 of those parts are shaded blue. What fraction of the bar is shaded?",
      choices: [
        "5/3",
        "3/8",
        "5/8",
      ],
      correct: 2,
      hint: "Put the number of shaded parts on top and the total number of equal parts in the whole bar on the bottom.",
    },
    practice: {
      prompt:
        "Owen builds a fraction by laying three 1/4 fraction tiles end to end. Which fraction did Owen build and what does it represent?",
      choices: [
        "3/4, meaning 3 parts of size 1/4 where 4 equal parts make one whole",
        "4/3, meaning 4 parts of size 1/3 where 3 equal parts make one whole",
        "1/3, meaning 1 part out of 3 tiles placed on the desk",
      ],
      correct: 0,
    },
    sort: {
      prompt:
        "Match each fraction built from unit fractions to its accurate description.",
      pairs: [
        ["5/6", "5 equal parts of size 1/6"],
        ["2/3", "2 equal parts of size 1/3"],
        ["7/8", "7 equal parts of size 1/8"],
        ["5/4", "5 equal parts of size 1/4 (more than 1 whole)"],
      ],
    },
    check: {
      prompt:
        "A rectangle is partitioned into 6 equal regions, with 5 regions shaded green and 1 region left white. Which statement accurately describes the shaded fraction?",
      choices: [
        "The shaded region is 5/1 because 5 parts are shaded and 1 part is unshaded",
        "The shaded region is 5/6 because it is made of five 1/6 unit fractions",
        "The shaded region is 1/6 because only 1 part remains unshaded",
      ],
      correct: 1,
    },
    reteach:
      "Line up individual plastic 1/8 tiles right under the 1-whole bar and count them aloud as you slide each tile in: one-eighth, two-eighths, three-eighths, four-eighths, five-eighths! Notice that the size of every piece stays 1/8 while the top number simply counts how many pieces you placed. Never write shaded-over-unshaded—the denominator always counts ALL equal parts in one whole.",
    transfer: {
      setting: "At the snack station",
      prompt:
        "A square trail-mix pan is sliced into 8 equal portions, and 3 portions are filled with toasted almonds. What fraction of the pan holds almonds?",
      choices: [
        "3/5 of the pan",
        "5/8 of the pan",
        "3/8 of the pan",
      ],
      correct: 2,
    },
    show: {
      prompt:
        "A fabric strip is sewn from 6 equal-sized squares, and 4 of those squares are dark blue. Which fraction names the blue section and explains how it is built?",
      choices: [
        "4/6, built from four copies of the unit fraction 1/6",
        "4/2, built from 4 blue squares and 2 white squares",
        "6/4, built from six copies of the unit fraction 1/4",
      ],
      correct: 0,
      rubric: {
        what: "building and interpreting fractions a/b as a copies of the unit fraction 1/b",
        notYet:
          "Writes the ratio of shaded parts to unshaded parts (such as 4/2) instead of comparing shaded parts to the total equal parts in the whole.",
        partly:
          "Identifies unit fractions 1/b accurately, yet reverses numerator and denominator when naming non-unit fractions like 5/8.",
        yes: "Builds and names both unit fractions 1/b and non-unit fractions a/b accurately as counts of equal-sized parts of one whole.",
      },
    },
  },

  "ccss.math.3.nf.a.2a": {
    materials: "laminated 0-to-1 number lines, fraction strips, and dry-erase markers",
    teach:
      "A unit fraction 1/b also marks an exact location on a number line between 0 and 1. Start with the whole segment from 0 to 1 and divide that distance into b equal intervals—for fourths, draw 3 evenly spaced interior marks to create 4 equal spaces. Place your finger at 0 and hop across the very first equal space: the point where that first space ends is 1/4.",
    guided: {
      prompt:
        "A number line segment from 0 to 1 is divided into 6 equal intervals. What unit fraction belongs at the endpoint of the first interval after 0?",
      choices: [
        "1/6",
        "1/5",
        "1/7",
      ],
      correct: 0,
      hint: "Count the equal spaces between 0 and 1, not the interior tick marks, to find the denominator.",
    },
    practice: {
      prompt:
        "How should you partition the 0-to-1 segment on a number line to mark 1/8 accurately?",
      choices: [
        "Draw 8 interior marks between 0 and 1 and label the first mark 1/8",
        "Divide the 0-to-1 space into 8 equal intervals and mark the endpoint of the first interval",
        "Mark a point halfway between 0 and 1 and label it 1/8",
      ],
      correct: 1,
    },
    sort: {
      prompt:
        "Match each number-line partition between 0 and 1 to the unit fraction at the first mark after 0.",
      pairs: [
        ["2 equal intervals (1 interior mark)", "1/2"],
        ["3 equal intervals (2 interior marks)", "1/3"],
        ["4 equal intervals (3 interior marks)", "1/4"],
        ["8 equal intervals (7 interior marks)", "1/8"],
      ],
    },
    check: {
      prompt:
        "Jordan places 3 evenly spaced tick marks between 0 and 1, creating 4 equal intervals, and labels the first tick mark 1/3. What error did Jordan make?",
      choices: [
        "Jordan should have labeled the 0 point as 1/3",
        "Jordan divided the interval into halves instead of thirds",
        "Jordan counted the 3 interior tick marks instead of the 4 equal intervals, so the mark is actually 1/4",
      ],
      correct: 2,
    },
    reteach:
      "Lay a 1/4 fraction strip directly along a 0-to-1 number line with its left edge lined up on 0. Trace the right end of that single strip onto the line and label it 1/4. Slide the strip three more times to check that exactly 4 equal jumps carry you from 0 to 1! Always count jumps (intervals), never tick marks.",
    transfer: {
      setting: "Along the park trail",
      prompt:
        "A 1-mile nature trail runs from mile 0 to mile 1 and is divided into 3 equal stretches by water fountains. At what mile marker does the first water fountain after the trailhead sit?",
      choices: [
        "1/3 mile",
        "1/2 mile",
        "1/4 mile",
      ],
      correct: 0,
    },
    show: {
      prompt:
        "A 0-to-1 number line shows 5 evenly spaced interior tick marks between 0 and 1. How many equal intervals partition the whole, and what unit fraction names the first tick mark after 0?",
      choices: [
        "5 equal intervals, so the first tick mark is 1/5",
        "6 equal intervals, so the first tick mark is 1/6",
        "7 equal intervals, so the first tick mark is 1/7",
      ],
      correct: 1,
      rubric: {
        what: "partitioning the 0-to-1 interval into b equal lengths and locating 1/b at the end of the first length",
        notYet:
          "Counts tick marks instead of equal spaces, or draws unevenly spaced marks when locating 1/b on the 0-to-1 segment.",
        partly:
          "Locates 1/2 and 1/4 accurately on a number line, yet draws b interior marks instead of b − 1 when partitioning sixths or eighths.",
        yes: "Partitions the 0-to-1 interval into b equal lengths and accurately identifies the first interval's endpoint as 1/b.",
      },
    },
  },

  "ccss.math.3.nf.a.3a": {
    materials: "aligned double number-line boards and same-length fraction strips",
    teach:
      "Two fractions name the exact same number whenever they cover the same amount of an equal-sized whole or land on the exact same point on aligned 0-to-1 number lines. Line up a fourths strip right above an eighths strip of the exact same length: 1/4 matches 2/8, and 3/4 matches 6/8. Even though the digits look different, the size of each shaded length is identical, so those fractions are equivalent.",
    guided: {
      prompt:
        "On two aligned 0-to-1 number lines of equal length, a dot at 3/4 on the top line sits directly above a dot at 6/8 on the bottom line. What does that alignment show?",
      choices: [
        "6/8 is greater than 3/4 because 8 is greater than 4",
        "3/4 and 6/8 are equivalent fractions naming the same point",
        "3/4 is greater than 6/8 because fourths are larger pieces",
      ],
      correct: 1,
      hint: "Look at whether the two dots sit at different spots or at the exact same spot along the equal 0-to-1 lines.",
    },
    practice: {
      prompt:
        "Two identical fraction bars sit side by side: Bar A is split into 3 equal parts with 2 shaded (2/3), and Bar B is split into 6 equal parts with 4 shaded (4/6). Why are 2/3 and 4/6 equivalent?",
      choices: [
        "Both fractions have even numbers on top",
        "Adding 2 to the top and 3 to the bottom always keeps fractions equal",
        "Both shaded sections cover the exact same length of an equal-sized whole",
      ],
      correct: 2,
    },
    sort: {
      prompt:
        "Sort each pair of fractions of the same whole into whether they are equivalent or not equivalent.",
      pairs: [
        ["1/2 and 4/8", "Equivalent fractions"],
        ["1/3 and 2/6", "Equivalent fractions"],
        ["2/4 and 2/6", "Not equivalent"],
        ["3/6 and 3/8", "Not equivalent"],
      ],
    },
    check: {
      prompt:
        "Which pair of fractions lands on TWO DIFFERENT points on aligned 0-to-1 number lines?",
      choices: [
        "2/3 and 3/6",
        "1/2 and 3/6",
        "1/4 and 2/8",
      ],
      correct: 0,
    },
    reteach:
      "Stack your 1/2 strip, two 1/4 strips, three 1/6 strips, and four 1/8 strips directly underneath one another with their left edges touching the same vertical line. Run a ruler straight down their right edges—all four rows stop at the exact same line! Now place two 1/6 strips under a 1/3 strip to see why 1/3 = 2/6, while placing two 1/8 strips next to 1/3 shows a clear gap because they are NOT equivalent.",
    transfer: {
      setting: "In the craft room",
      prompt:
        "Elena and Marcus cut identical 1-foot ribbon strips. Elena marks her strip into 6 equal segments and paints 2 segments (2/6), while Marcus marks his into 3 equal segments and paints 1 segment (1/3). Who painted a longer length of ribbon?",
      choices: [
        "Elena painted twice as much because 2 is greater than 1",
        "Both students painted the exact same length of ribbon",
        "Marcus painted more because thirds are bigger than sixths",
      ],
      correct: 1,
    },
    show: {
      prompt:
        "What guarantees that two fractions such as 2/4 and 4/8 represent the exact same number?",
      choices: [
        "Both fractions have an even numerator and an even denominator",
        "Both fractions contain the digit 4",
        "They land on the exact same point on aligned equal-length 0-to-1 number lines",
      ],
      correct: 2,
      rubric: {
        what: "identifying equivalent fractions by equal covered area or identical position on aligned number lines",
        notYet:
          "Judges fractions with larger digits as automatically larger instead of checking covered size or number-line position.",
        partly:
          "Recognizes 1/2 = 2/4 on models, yet needs prompting to test pairs like 2/3 and 4/6 or reject non-equivalent pairs like 2/3 and 3/6.",
        yes: "Uses aligned number lines and same-whole models to sort equivalent and non-equivalent fraction pairs accurately by size.",
      },
    },
  },

  "ccss.math.3.nf.a.3b": {
    materials: "folded paper fraction strips, visual area grids, and colored pencils",
    teach:
      "You can generate an equivalent fraction visually by cutting every part of a model into the same number of smaller equal pieces—or by merging equal groups of small pieces into larger ones. Shade 2/3 on a paper bar, then fold the entire bar cleanly in half so each third splits into 2 smaller pieces. Nothing new was shaded, yet the bar now shows 4 shaded parts out of 6 equal parts, proving 2/3 = 4/6.",
    guided: {
      prompt:
        "A fraction bar shows 1/4 shaded. You split every fourth into 2 equal parts across the entire bar. What equivalent fraction does the bar show now?",
      choices: [
        "1/8",
        "2/4",
        "2/8",
      ],
      correct: 2,
      hint: "Both the 1 shaded part and all 4 total parts double in count when each fourth is cut in half.",
    },
    practice: {
      prompt:
        "A circular model has 6 equal wedges with 4 wedges shaded (4/6). If you erase every second dividing line to merge pairs of neighboring sixths into larger equal wedges, what equivalent fraction do you form?",
      choices: [
        "2/3",
        "2/6",
        "4/3",
      ],
      correct: 0,
    },
    sort: {
      prompt:
        "Match each starting fraction to the equivalent fraction produced by splitting or merging equal parts.",
      pairs: [
        ["1/2 (split each half into 3 equal parts)", "3/6"],
        ["3/4 (split each fourth into 2 equal parts)", "6/8"],
        ["2/6 (merge pairs of sixths)", "1/3"],
        ["4/8 (merge groups of four eighths)", "1/2"],
      ],
    },
    check: {
      prompt:
        "On a 0-to-1 number line marked in fourths, you split every fourth interval in half to mark eighths. Which fraction lands on the exact same tick mark as 3/4?",
      choices: [
        "4/8",
        "6/8",
        "5/8",
      ],
      correct: 1,
    },
    reteach:
      "Fold a rectangular paper strip into 3 equal sections and shade 1 section to show 1/3. Now fold the paper lengthwise right across the middle and unfold it! Count the smaller equal rectangles: 6 total, with 2 shaded. Because you did not color any new paper, 1/3 and 2/6 cover the exact same area. Every time you split each part into 2, both the shaded count and the total-parts count double.",
    transfer: {
      setting: "In the test kitchen",
      prompt:
        "A muffin recipe calls for 1/2 cup of rolled oats, but only a 1/6-cup measuring scoop is clean. How many level 1/6-cup scoops equal 1/2 cup?",
      choices: [
        "2 scoops, because 2/6 equals 1/2",
        "4 scoops, because 4/6 equals 1/2",
        "3 scoops, because 3/6 equals 1/2",
      ],
      correct: 2,
    },
    show: {
      prompt:
        "Which visual step changes a shaded model of 1/3 into an equivalent model of 2/6?",
      choices: [
        "Cut every one of the 3 equal parts into 2 equal pieces so 2 of 6 parts are shaded",
        "Shade 1 extra third and add 3 more unshaded parts onto the end of the strip",
        "Cut only the shaded third in half while leaving the two unshaded thirds whole",
      ],
      correct: 0,
      rubric: {
        what: "generating simple equivalent fractions and justifying equality with visual area or number-line models",
        notYet:
          "Adds the same number to numerator and denominator (such as turning 1/3 into 2/4) or splits only the shaded portion without partitioning the rest of the whole.",
        partly:
          "Generates an equivalent for 1/2 accurately, yet needs support generating equivalents for thirds or fourths like 2/3 = 4/6 or 3/4 = 6/8.",
        yes: "Generates simple equivalent fractions by uniformly splitting or merging equal parts and proves equivalence clearly with a model or number line.",
      },
    },
  },

  "ccss.math.3.nf.a.3c": {
    materials: "multi-whole number lines (0 to 4), fraction circles, and dry-erase boards",
    teach:
      "Every whole number can be written in fraction form! When each whole stays undivided (1 part per whole), 1 equals 1/1, 2 equals 2/1, and 3 equals 3/1. Whole numbers also appear whenever a partitioned whole fills completely: on a number line cut into halves, 2/2 lands on 1, 4/2 lands on 2, and 6/2 lands on 3, because every 2 halves complete one full whole.",
    guided: {
      prompt:
        "On a number line from 0 to 4 where each whole interval stays intact as 1 piece, which fraction marks the exact same point as the whole number 4?",
      choices: [
        "4/1",
        "1/4",
        "4/4",
      ],
      correct: 0,
      hint: "Count 4 whole jumps when 1 jump equals 1 whole, placing 1 in the denominator.",
    },
    practice: {
      prompt:
        "A number line is partitioned into thirds, so every 3 thirds complete 1 whole. Which whole number sits at the exact same location as 9/3?",
      choices: [
        "9 wholes",
        "3 wholes",
        "6 wholes",
      ],
      correct: 1,
    },
    sort: {
      prompt:
        "Match each fraction to the exact whole number it equals.",
      pairs: [
        ["6/6", "1 whole"],
        ["8/4", "2 wholes"],
        ["12/4", "3 wholes"],
        ["4/1", "4 wholes"],
      ],
    },
    check: {
      prompt:
        "Which fraction in this group equals the whole number 2?",
      choices: [
        "4/8",
        "6/4",
        "8/4",
      ],
      correct: 2,
    },
    reteach:
      "Picture whole granola bars cut into equal fourths—it takes 4 fourths to rebuild 1 whole bar. Count fourths aloud on a number line starting at 0: 1/4, 2/4, 3/4, 4/4 (that's 1 whole!), 5/4, 6/4, 7/4, 8/4 (that's 2 wholes!), 9/4, 10/4, 11/4, 12/4 (that's 3 wholes!). Whenever the top number divides evenly by the bottom number, the fraction lands directly on a whole number.",
    transfer: {
      setting: "At the bake sale",
      prompt:
        "Volunteers slice every pan of cornbread into 6 equal squares (1/6 of a pan each). By noon, they have sold 18/6 pans of cornbread. How many whole pans did they sell?",
      choices: [
        "3 whole pans",
        "6 whole pans",
        "12 whole pans",
      ],
      correct: 0,
    },
    show: {
      prompt:
        "Which pair of fractions BOTH equal the whole number 4?",
      choices: [
        "4/4 and 8/4",
        "4/1 and 8/2",
        "1/4 and 2/8",
      ],
      correct: 1,
      rubric: {
        what: "expressing whole numbers as fractions and identifying fractions equivalent to whole numbers",
        notYet:
          "Confuses 4/1 with 1/4 or reads 4/4 as 4 instead of recognizing that 4 parts of size 1/4 equal 1 whole.",
        partly:
          "Recognizes n/n = 1 accurately, yet hesitates when identifying fractions equal to whole numbers greater than 1 such as 9/3 or 8/2.",
        yes: "Writes whole numbers as n/1, identifies fractions equal to whole numbers on models or number lines, and explains why using groups of whole-making unit fractions.",
      },
    },
  },

  "ccss.math.3.nf.a.3d": {
    materials: "same-length fraction bars, comparison symbol cards (<, =, >), and paper circles of two sizes",
    teach:
      "Comparing two fractions only makes sense when both fractions refer to the exact same whole—1/2 of a grape is nowhere near 1/2 of a watermelon! When two fractions of the same whole share a denominator, the pieces have the same size, so more pieces mean a larger fraction (5/6 > 3/6). When they share a numerator, you have the same number of pieces, so fewer total cuts make larger pieces (2/3 > 2/8).",
    guided: {
      prompt:
        "Two identical ribbon rolls are each marked in sixths. Roll A has 5/6 unrolled and Roll B has 3/6 unrolled. Which comparison is accurate?",
      choices: [
        "5/6 < 3/6, because 5 sixths leave fewer pieces rolled up",
        "5/6 > 3/6, because sixths are the same size and 5 pieces exceed 3 pieces",
        "5/6 = 3/6, because both rolls are divided into sixths",
      ],
      correct: 1,
      hint: "Since both denominators are 6, every piece is the exact same size—just compare how many sixths each roll has.",
    },
    practice: {
      prompt:
        "Two identical oat bars are cut differently: Bar X has 2/3 eaten and Bar Y has 2/8 eaten. Which comparison accurately compares the eaten amounts?",
      choices: [
        "2/3 < 2/8, because 8 is greater than 3",
        "2/3 = 2/8, because both bars have 2 pieces eaten",
        "2/3 > 2/8, because thirds are larger pieces than eighths",
      ],
      correct: 2,
    },
    sort: {
      prompt:
        "Match each same-whole fraction pair to the comparison symbol that makes a true statement.",
      pairs: [
        ["5/8 ___ 7/8", "< (less than)"],
        ["3/4 ___ 3/8", "> (greater than)"],
        ["4/6 ___ 2/6", "> (greater than)"],
        ["2/6 ___ 2/3", "< (less than)"],
      ],
    },
    check: {
      prompt:
        "Noah eats 1/2 of a small mini-muffin while Priya eats 1/2 of a large sheet cake. Noah claims they ate the exact same amount of food because 1/2 = 1/2. Why is Noah's comparison NOT valid?",
      choices: [
        "The two halves come from different-sized wholes, so their actual amounts are not equal",
        "One-half cannot be written with an equal sign",
        "Sheet cakes can only be cut into eighths instead of halves",
      ],
      correct: 0,
    },
    reteach:
      "Lay one 1/3 tile beside one 1/6 tile from the same fraction set. Notice immediately that the 1/3 tile is twice as long as the 1/6 tile! Cutting one whole into MORE pieces makes EVERY piece SMALLER. So when the top numbers match—like 4/6 versus 4/8—you have 4 larger pieces versus 4 smaller pieces, making 4/6 clearly greater than 4/8.",
    transfer: {
      setting: "On the hiking map",
      prompt:
        "Two trail maps are the exact same length: hikers finished 4/6 of the Pine Loop and 4/8 of the Cedar Loop. Which comparison accurately shows which loop has a greater fraction finished?",
      choices: [
        "4/6 < 4/8, because eighths have a larger bottom number",
        "4/6 > 4/8, because sixths are larger parts than eighths when both wholes match",
        "4/6 = 4/8, because hikers completed 4 sections on each trail",
      ],
      correct: 1,
    },
    show: {
      prompt:
        "Two identical rectangular garden beds are planted with tomatoes: Bed 1 has 3/4 planted and Bed 2 has 3/6 planted. Which statement is true?",
      choices: [
        "3/4 < 3/6 because 4 is less than 6",
        "3/4 = 3/6 because both beds have 3 planted sections",
        "3/4 > 3/6 because fourths are larger than sixths on equal-sized wholes",
      ],
      correct: 2,
      rubric: {
        what: "comparing fractions with the same numerator or same denominator while verifying equal wholes",
        notYet:
          "Compares denominators as whole numbers (claiming 2/8 > 2/3 because 8 > 3) or accepts comparisons across unequal wholes.",
        partly:
          "Compares same-denominator fractions reliably, yet reverses the inequality when comparing same-numerator fractions like 3/4 and 3/6.",
        yes: "Accurately compares same-denominator and same-numerator fractions with >, =, or < and explains why both fractions must reference the same whole.",
      },
    },
  },

  // =========================================================================
  // OPERATIONS AND ALGEBRAIC THINKING (8 skills)
  // =========================================================================

  "ccss.math.3.oa.a.1": {
    materials: "two-color counters, equal-group sorting cups, and rectangular array dot cards",
    teach:
      "A multiplication expression like 5 × 7 tells you the total number of objects when you combine equal groups of the same size—specifically 5 equal groups with 7 objects in every group, giving 35 objects in all. The first factor names the number of groups (or rows in an array), and the second factor names how many objects sit in each group. If the groups do NOT hold equal amounts, you must add rather than multiply.",
    guided: {
      prompt:
        "Which situation accurately represents the multiplication expression 5 × 7?",
      choices: [
        "5 seed packets placed beside 7 loose seeds on a table",
        "12 seed packets divided into 5 shelves",
        "5 seed packets with 7 wildflower seeds inside every packet",
      ],
      correct: 2,
      hint: "Look for 5 equal groups where every single group contains the exact same number of 7 items.",
    },
    practice: {
      prompt:
        "A school band lines up in 6 equal rows with 8 musicians standing in each row. Which expression and total match this array?",
      choices: [
        "6 × 8 = 48 musicians",
        "6 + 8 = 14 musicians",
        "8 − 6 = 2 musicians",
      ],
      correct: 0,
    },
    sort: {
      prompt:
        "Match each equal-groups or array model to the multiplication expression that describes it.",
      pairs: [
        ["4 trays with 6 clay bowls on each tray", "4 × 6 = 24"],
        ["7 bags with 3 marbles inside each bag", "7 × 3 = 21"],
        ["5 rows of 9 desks in a classroom", "5 × 9 = 45"],
        ["8 nests with 4 speckled eggs in each nest", "8 × 4 = 32"],
      ],
    },
    check: {
      prompt:
        "In the equation 3 × 9 = 27 describing 3 library shelves holding 9 hardcover books each, what does each factor stand for?",
      choices: [
        "3 is the total number of books and 9 is the number of empty shelves",
        "3 is the number of equal shelves and 9 is the number of books on each shelf",
        "3 and 9 are two unequal piles of books added together",
      ],
      correct: 1,
    },
    reteach:
      "Place 4 cups in a row and drop 6 counters into every cup. Count by sixes as you point to each cup: 6, 12, 18, 24! Writing 4 × 6 is simply a compact way to describe 4 equal groups of 6 (6 + 6 + 6 + 6). Now compare that to putting 4 counters in one cup and 6 in another cup—those groups are unequal, so that story is 4 + 6 = 10, not multiplication.",
    transfer: {
      setting: "In the bike shop",
      prompt:
        "A display wall holds 4 horizontal racks with 5 bicycle helmets hanging evenly on every rack. Which model and total describe the helmets on the wall?",
      choices: [
        "4 helmets plus 5 racks, giving 9 helmets",
        "5 unequal clusters of 4, giving 16 helmets",
        "4 equal groups of 5, giving 20 helmets",
      ],
      correct: 2,
    },
    show: {
      prompt:
        "Which situation CANNOT be represented by the product 6 × 4?",
      choices: [
        "One basket holds 6 apples and a second basket holds 4 apples",
        "6 cartons each contain 4 glass jars of honey",
        "6 rows of 4 folding chairs face the auditorium stage",
      ],
      correct: 0,
      rubric: {
        what: "interpreting whole-number products as total objects in equal groups or arrays",
        notYet:
          "Treats multiplication like addition (computing 6 + 4 for 6 × 4) or applies multiplication to stories with unequal group sizes.",
        partly:
          "Matches arrays to multiplication accurately, yet has difficulty explaining what each factor represents in a word context.",
        yes: "Models products accurately with equal groups or arrays, identifies the meaning of both factors, and distinguishes multiplication from additive unequal groups.",
      },
    },
  },

  "ccss.math.3.oa.a.2": {
    materials: "counters, sharing plates, grouping hoops, and division story cards",
    teach:
      "A division quotient like 56 ÷ 8 = 7 can describe two distinct equal-groups actions. In equal sharing, you deal 56 counters fairly onto 8 plates, and the quotient 7 tells the size of each share (7 counters per plate). In equal grouping, you pack 56 counters into hoops of 8 counters each, and the quotient 7 tells how many equal groups you formed (7 hoops). Reading the story carefully reveals which meaning the quotient represents.",
    guided: {
      prompt:
        "An art class shares 36 paper cranes equally among 4 display tables, shown by 36 ÷ 4 = 9. What does the quotient 9 stand for in this story?",
      choices: [
        "9 paper cranes placed on each display table",
        "9 display tables needed in the art room",
        "9 extra cranes left over after sharing",
      ],
      correct: 0,
      hint: "You already know there are 4 tables, so the unknown answer tells how many cranes land on one table.",
    },
    practice: {
      prompt:
        "A tennis coach packs 45 tennis balls into tubes that hold 5 balls each, modeled by 45 ÷ 5 = 9. What does the quotient 9 represent?",
      choices: [
        "The number of tennis balls packed inside each tube",
        "The number of tubes filled with 5 balls each",
        "The total number of tennis balls the coach started with",
      ],
      correct: 1,
    },
    sort: {
      prompt:
        "Sort each division story by whether the quotient tells the size of each share or the number of equal groups.",
      pairs: [
        ["Dealing 28 cards fairly to 4 players (28 ÷ 4 = 7)", "Size of each share"],
        ["Splitting 32 liters of juice evenly into 8 jugs (32 ÷ 8 = 4)", "Size of each share"],
        ["Packing 40 apples with 8 apples per bag (40 ÷ 8 = 5)", "Number of equal groups"],
        ["Cutting a 27-foot rope into 3-foot jump ropes (27 ÷ 3 = 9)", "Number of equal groups"],
      ],
    },
    check: {
      prompt:
        "Which story represents 56 ÷ 8 = 7 where the quotient 7 names the number of equal groups?",
      choices: [
        "Sharing 56 stickers equally among 8 notebooks puts 7 stickers in each notebook",
        "Subtracting 8 pages from a 56-page booklet leaves 48 pages",
        "Packing 56 granola bars with 8 bars in every box fills 7 boxes",
      ],
      correct: 2,
    },
    reteach:
      "Act out 24 ÷ 4 = 6 two ways with 24 counters. First, set out 4 empty cups and deal counters one by one into the 4 cups until none remain—count inside one cup: 6 counters per cup! Second, pull out bunches of 4 counters at a time and circle each bunch—count the circles: 6 groups of 4! Both models give the quotient 6, yet the units change from 'items per group' to 'number of groups.'",
    transfer: {
      setting: "In the ceramics studio",
      prompt:
        "A potter arranges 42 glazed mugs evenly across 6 kiln shelves so every shelf holds the same amount. How many mugs sit on each shelf?",
      choices: [
        "7 mugs per shelf",
        "6 mugs per shelf",
        "8 mugs per shelf",
      ],
      correct: 0,
    },
    show: {
      prompt:
        "Two stories both use 48 ÷ 6 = 8. Story A deals 48 beads evenly into 6 trays; Story B puts 6 beads in every pouch until all 48 beads are packed. What does 8 mean in each story?",
      choices: [
        "8 trays in Story A, and 8 beads per pouch in Story B",
        "8 beads per tray in Story A, and 8 pouches filled in Story B",
        "8 beads left over in both Story A and Story B",
      ],
      correct: 1,
      rubric: {
        what: "interpreting whole-number quotients as either the size of each share or the number of equal groups",
        notYet:
          "Confuses the divisor with the quotient or applies subtraction when a story describes equal sharing or equal grouping.",
        partly:
          "Solves sharing-equally stories accurately, yet struggles to recognize measurement-grouping stories (known group size, unknown number of groups) as division.",
        yes: "Distinguishes partitive (size of each share) and quotitive (number of equal groups) division stories and accurately interprets the quotient in both.",
      },
    },
  },

  "ccss.math.3.oa.a.3": {
    materials: "tape-diagram strips, grid paper for arrays, and equation cards with unknown symbols",
    teach:
      "Multiplication and division within 100 solve three major kinds of real-world stories: equal groups, arrays, and measurement amounts. Before picking an operation, ask whether you already know the total! If you know the number of equal groups and the size of each group (such as 8 rows of 9 chairs), multiply to find the total (8 × 9 = n). If you already know the total and are splitting it into equal pieces or groups (such as cutting 54 inches of ribbon into 6-inch pieces), divide (54 ÷ 6 = p).",
    guided: {
      prompt:
        "A tailor cuts a 54-inch length of satin ribbon into equal bookmarks that are each 6 inches long. Which equation and solution find the number of bookmarks (p)?",
      choices: [
        "54 − 6 = p, so p = 48 bookmarks",
        "54 ÷ 6 = p, so p = 9 bookmarks",
        "54 × 6 = p, so p = 324 bookmarks",
      ],
      correct: 1,
      hint: "You already know the total ribbon length (54 inches) and the equal size of each piece (6 inches), so divide to find how many pieces fit.",
    },
    practice: {
      prompt:
        "A school auditorium sets up 8 equal rows with 9 folding chairs in every row for a poetry night. How many chairs are arranged in total?",
      choices: [
        "64 folding chairs",
        "81 folding chairs",
        "72 folding chairs",
      ],
      correct: 2,
    },
    sort: {
      prompt:
        "Match each word problem to the equation with unknown n that models it.",
      pairs: [
        ["7 crates each holding 8 cantaloupes: find total fruit", "7 × 8 = n (n = 56)"],
        ["64 novels placed evenly into 8 bins: find books per bin", "64 ÷ 8 = n (n = 8)"],
        ["A 36-foot banner cut into 4-foot sections: find section count", "36 ÷ 4 = n (n = 9)"],
        ["9 strips of tape each 7 cm long: find combined length", "9 × 7 = n (n = 63)"],
      ],
    },
    check: {
      prompt:
        "A librarian distributes 64 graphic novels evenly across 8 display bins. Which operation and answer find how many graphic novels go into each bin?",
      choices: [
        "Divide: 64 ÷ 8 = 8 graphic novels per bin",
        "Multiply: 64 × 8 = 512 graphic novels per bin",
        "Subtract: 64 − 8 = 56 graphic novels per bin",
      ],
      correct: 0,
    },
    reteach:
      "Draw a quick tape diagram before touching a single number. Put a long bracket across the entire bar for the total, and draw equal boxes inside for the groups or measured pieces. Is the long total bracket marked with a question mark? Then multiply! Do you already know the total on the long bracket while either a box size or the count of boxes is missing? Then divide!",
    transfer: {
      setting: "In the woodworking corner",
      prompt:
        "A student cuts 7 wooden dowels that are each 9 centimeters long to frame a miniature bridge. What is the combined length of all 7 dowels?",
      choices: [
        "16 centimeters",
        "63 centimeters",
        "56 centimeters",
      ],
      correct: 1,
    },
    show: {
      prompt:
        "A garden club plants 56 tulip bulbs in neat rows with 7 bulbs in each row. Which equation with unknown r and solution accurately match the garden?",
      choices: [
        "56 − 7 = r, giving r = 49 rows",
        "56 × 7 = r, giving r = 392 rows",
        "56 ÷ 7 = r, giving r = 8 rows",
      ],
      correct: 2,
      rubric: {
        what: "solving equal-groups, array, and measurement multiplication and division stories within 100",
        notYet:
          "Selects addition or subtraction for equal-groups stories, or multiplies when the total is already known and must be partitioned.",
        partly:
          "Solves equal-groups stories accurately, yet hesitates on measurement division stories or omits an equation with an unknown symbol.",
        yes: "Models equal-groups, array, and measurement stories within 100 using an equation with a symbol for the unknown and computes accurately.",
      },
    },
  },

  "ccss.math.3.oa.a.4": {
    materials: "fact-family triangle cards, multiplication charts, and dry-erase equation strips",
    teach:
      "Every multiplication and division fact links three whole numbers into one fact family, such as 6, 8, and 48. The missing number can hide in ANY spot—not only after the equal sign! In 8 × ? = 48, ask what times 8 equals 48 (6). In ? ÷ 6 = 8, the missing number is the whole total being divided, so multiply the two parts: 6 × 8 = 48. Always substitute your answer back into the original equation to make sure both sides balance.",
    guided: {
      prompt:
        "Find the missing whole number that makes the equation 7 × ? = 56 true.",
      choices: [
        "? = 7",
        "? = 9",
        "? = 8",
      ],
      correct: 2,
      hint: "Skip-count by 7s or use a known nearby fact like 7 × 7 = 49, then add one more 7 to reach 56.",
    },
    practice: {
      prompt:
        "Which whole number replaces the question mark to make ? ÷ 6 = 8 a true equation?",
      choices: [
        "? = 48",
        "? = 14",
        "? = 2",
      ],
      correct: 0,
    },
    sort: {
      prompt:
        "Match each multiplication or division equation to the missing whole number that makes it true.",
      pairs: [
        ["72 ÷ ? = 9", "? = 8"],
        ["? × 7 = 42", "? = 6"],
        ["5 = ? ÷ 9", "? = 45"],
        ["4 × ? = 36", "? = 9"],
      ],
    },
    check: {
      prompt:
        "What missing whole number makes 72 ÷ ? = 9 true?",
      choices: [
        "? = 7",
        "? = 8",
        "? = 63",
      ],
      correct: 1,
    },
    reteach:
      "Place the three numbers of an equation onto a fact-family triangle: the product (largest number, or dividend in division) sits at the TOP peak, and the two factors sit at the bottom corners. In ? ÷ 6 = 8, the top peak is blank while 6 and 8 sit at the bottom—multiply the bottom corners (6 × 8 = 48) to fill the peak! When the peak is known (like 72 ÷ ? = 9), divide the peak by the known bottom corner (72 ÷ 9 = 8).",
    transfer: {
      setting: "In the supply storeroom",
      prompt:
        "A storeroom chart has a smudged entry: ? × 9 = 54 boxes arranged in 9 neat columns. How many rows of boxes are stored?",
      choices: [
        "7 rows",
        "8 rows",
        "6 rows",
      ],
      correct: 2,
    },
    show: {
      prompt:
        "Which whole number makes the equation 6 = ? ÷ 7 true?",
      choices: [
        "? = 42",
        "? = 13",
        "? = 1",
      ],
      correct: 0,
      rubric: {
        what: "determining the unknown whole number in any position of a multiplication or division equation",
        notYet:
          "Adds or subtracts the two given numbers, or treats the number immediately before the equal sign as always being the product.",
        partly:
          "Finds missing factors in a × ? = c equations reliably, yet gets confused when the dividend is unknown (? ÷ b = c) or the single number sits on the left.",
        yes: "Accurately solves for an unknown whole number in any position of multiplication and division equations and verifies balance.",
      },
    },
  },

  "ccss.math.3.oa.b.5": {
    materials: "rotatable dot-array cards, snap-cube rods, and property anchor charts",
    teach:
      "Three properties of multiplication let you reshape harder problems into friendlier facts. By the commutative property, rotating an array swaps factors without changing the total: 4 × 8 = 8 × 4 = 32. By the associative property, you can regroup three factors in any order: 7 × 2 × 5 = 7 × (2 × 5) = 7 × 10 = 70. By the distributive property, you can split one factor into two easier addends: 8 × 6 = (8 × 5) + (8 × 1) = 40 + 8 = 48.",
    guided: {
      prompt:
        "To multiply 7 × 2 × 5 mentally, you regroup the factors as 7 × (2 × 5). What simplified step and product does this create?",
      choices: [
        "7 × 10 = 70",
        "7 × 7 = 49",
        "14 × 10 = 140",
      ],
      correct: 0,
      hint: "Multiply inside the parentheses first (2 × 5 = 10), then multiply 7 by that friendly ten.",
    },
    practice: {
      prompt:
        "Use the distributive property to solve 8 × 6 by breaking 6 apart into 5 + 1. What are the partial products and total?",
      choices: [
        "(8 × 5) + 1 = 41",
        "(8 × 5) + (8 × 1) = 48",
        "(8 + 5) × (8 + 1) = 117",
      ],
      correct: 1,
    },
    sort: {
      prompt:
        "Match each multiplication strategy to the property of operations it uses.",
      pairs: [
        ["Rewriting 4 × 9 as 9 × 4", "Commutative property"],
        ["Regrouping (3 × 2) × 5 as 3 × (2 × 5)", "Associative property"],
        ["Breaking 7 × 8 into (7 × 5) + (7 × 3)", "Distributive property"],
        ["Checking that 12 ÷ 3 does NOT equal 3 ÷ 12", "Order matters in division"],
      ],
    },
    check: {
      prompt:
        "You already know that 6 × 9 = 54. Which other multiplication equation is automatically true by the commutative property?",
      choices: [
        "6 × 8 = 54",
        "9 + 6 = 54",
        "9 × 6 = 54",
      ],
      correct: 2,
    },
    reteach:
      "Hold an array card showing 3 rows of 7 dots (21 dots). Turn the card a quarter turn sideways: now it shows 7 rows of 3 dots, and not a single dot disappeared! That visual turn proves the commutative property. For a tricky fact like 9 × 7, cover 2 columns with a strip of paper to reveal 9 × 5 = 45, then peek at the covered 9 × 2 = 18 and combine 45 + 18 = 63.",
    transfer: {
      setting: "In the school bakery",
      prompt:
        "A baker loads 4 crates, with 2 trays inside each crate and 5 blueberry muffins on every tray (4 × 2 × 5). Regrouping as 4 × (2 × 5) gives how many muffins altogether?",
      choices: [
        "40 muffins",
        "28 muffins",
        "11 muffins",
      ],
      correct: 0,
    },
    show: {
      prompt:
        "Luis solves 9 × 7 by splitting 7 into 5 + 2. Which expression accurately finishes his distributive strategy?",
      choices: [
        "(9 × 5) + 2 = 47",
        "(9 × 5) + (9 × 2) = 63",
        "(9 + 5) × 2 = 28",
      ],
      correct: 1,
      rubric: {
        what: "applying commutative, associative, and distributive properties as flexible multiplication strategies",
        notYet:
          "Applies the distributive split to only one part (computing (9 × 5) + 2) or assumes swapping numbers works in division as well.",
        partly:
          "Swaps two factors accurately using the commutative property, yet needs guidance regrouping three factors or splitting a factor cleanly.",
        yes: "Selects and applies commutative, associative, and distributive strategies accurately to simplify multiplication calculations and explains why they preserve the product.",
      },
    },
  },

  "ccss.math.3.oa.b.6": {
    materials: "fact-family cards, rectangular arrays, and multiplication tables",
    teach:
      "Every division question can be rewritten as a multiplication question with one missing factor! When you see 32 ÷ 8 = ?, ask yourself: '8 times what number equals 32?' Because 8 × 4 = 32, you immediately know 32 ÷ 8 = 4. Using known multiplication facts turns division into a familiar reverse step instead of having to memorize a brand-new table.",
    guided: {
      prompt:
        "Which missing-factor multiplication equation directly solves 42 ÷ 7 = ?, and what is the quotient?",
      choices: [
        "42 × 7 = ?, giving 294",
        "7 × ? = 42, giving 6",
        "7 + ? = 42, giving 35",
      ],
      correct: 1,
      hint: "Keep the divisor 7 as one factor and the dividend 42 as the target product.",
    },
    practice: {
      prompt:
        "Rewrite 64 ÷ 8 as a missing-factor multiplication fact to find the quotient.",
      choices: [
        "8 × 7 = 56, so 64 ÷ 8 = 7",
        "8 × 9 = 72, so 64 ÷ 8 = 9",
        "8 × 8 = 64, so 64 ÷ 8 = 8",
      ],
      correct: 2,
    },
    sort: {
      prompt:
        "Match each division problem to the missing-factor question that solves it.",
      pairs: [
        ["56 ÷ 7 = ?", "7 × ? = 56 (answer: 8)"],
        ["27 ÷ 3 = ?", "3 × ? = 27 (answer: 9)"],
        ["48 ÷ 6 = ?", "6 × ? = 48 (answer: 8)"],
        ["35 ÷ 5 = ?", "5 × ? = 35 (answer: 7)"],
      ],
    },
    check: {
      prompt:
        "You know the multiplication fact 9 × 6 = 54. Which division equation can you solve directly from that exact fact?",
      choices: [
        "54 ÷ 9 = 6",
        "54 ÷ 8 = 6",
        "9 ÷ 6 = 54",
      ],
      correct: 0,
    },
    reteach:
      "Think of a rectangular tile array holding 36 tiles arranged in 4 equal rows. You know the total (36) and the number of rows (4), and you want the length of each row. Ask: '4 rows of how many make 36?' Scan across the 4s row of your multiplication table until you hit 36, then look straight up to column 9. Because 4 × 9 = 36, 36 ÷ 4 = 9!",
    transfer: {
      setting: "In the art closet",
      prompt:
        "An art teacher stacks 36 watercolor palettes into neat piles of 4 palettes each (36 ÷ 4). Which missing-factor question and answer solve how many piles she makes?",
      choices: [
        "'36 times what equals 4?' giving 8 piles",
        "'4 times what equals 36?' giving 9 piles",
        "'4 plus what equals 36?' giving 32 piles",
      ],
      correct: 1,
    },
    show: {
      prompt:
        "Which multiplication equation CANNOT be used to solve 45 ÷ 5 = ?",
      choices: [
        "5 × ? = 45",
        "? × 5 = 45",
        "45 × 5 = ?",
      ],
      correct: 2,
      rubric: {
        what: "reframing division problems as unknown-factor multiplication equations",
        notYet:
          "Multiplies the dividend by the divisor (such as 45 × 5) or turns the division into a missing-addend equation.",
        partly:
          "Writes a matching missing-factor equation when prompted, yet occasionally places the dividend as a factor instead of as the product.",
        yes: "Consistently restates division expressions as unknown-factor multiplication equations and uses known multiplication facts to determine accurate quotients.",
      },
    },
  },

  "ccss.math.3.oa.d.8": {
    materials: "two-step problem graphic organizers, rounding number lines, and dry-erase boards",
    teach:
      "Many real stories need two separate math steps before you reach the final answer. Read once to picture what happens first and what happens second, then write an equation using a letter for the unknown—for example, 4 packs of 8 markers plus 15 loose markers gives (4 × 8) + 15 = m, so 32 + 15 = 47 markers. Finally, estimate by rounding to check reasonableness: 30 + 15 = 45, and 47 sits right beside 45!",
    guided: {
      prompt:
        "A robotics club starts with 50 batteries and installs 4 packs of 6 batteries into new cars. Using b for the batteries left, which equation and answer are accurate?",
      choices: [
        "50 + (4 × 6) = b, so b = 74 batteries",
        "50 − (4 + 6) = b, so b = 40 batteries",
        "50 − (4 × 6) = b, so b = 26 batteries",
      ],
      correct: 2,
      hint: "Find how many batteries were installed first (4 × 6 = 24), then subtract that amount from the starting 50.",
    },
    practice: {
      prompt:
        "Maya earns $18 walking a neighbor's dog and $24 raking leaves, then spends all of that money on 6 identical sketchbooks. What is the cost (s) of one sketchbook?",
      choices: [
        "$7 per sketchbook, from (18 + 24) ÷ 6 = s",
        "$6 per sketchbook, from (24 − 18) = s",
        "$36 per sketchbook, from (18 + 24) − 6 = s",
      ],
      correct: 0,
    },
    sort: {
      prompt:
        "Match each two-step story to the equation with a letter unknown that solves it.",
      pairs: [
        ["Buy 3 packs of 8 stickers, then give 5 away", "(3 × 8) − 5 = s (s = 19)"],
        ["Collect 14 red shells and 22 white shells, share among 4 jars", "(14 + 22) ÷ 4 = j (j = 9)"],
        ["Have 70 beads, lose 16, sort the rest into 6 equal bags", "(70 − 16) ÷ 6 = b (b = 9)"],
        ["Bake 5 trays of 6 rolls plus 12 extra rolls", "(5 × 6) + 12 = r (r = 42)"],
      ],
    },
    check: {
      prompt:
        "A produce stand started with 312 apples, sold 148 apples in the morning, and received 95 fresh apples at noon. A student calculates 555 apples. Check by rounding to the nearest ten (310 − 150 + 100 = 260). Is 555 reasonable?",
      choices: [
        "Yes, because 555 is bigger than 312 and fresh apples arrived at noon",
        "No, because the estimate is about 260 apples, showing 148 was added instead of subtracted",
        "Yes, because adding all three numbers always estimates the final stock",
      ],
      correct: 1,
    },
    reteach:
      "Split your scratch paper into three labeled boxes: Step 1 (hidden middle answer), Step 2 (final answer with a letter equation), and Sanity Check (rounded estimate). If a library starts with 92 books, lends out 28, and splits the rest onto 8 shelves, Step 1 finds the remaining books (92 − 28 = 64), Step 2 divides onto shelves (64 ÷ 8 = 8), and the Sanity Check sees 90 − 30 = 60 and 60 ÷ 8 ≈ 8—spot on!",
    transfer: {
      setting: "At the school breakfast",
      prompt:
        "A cafeteria chef prepares 3 trays of 9 blueberry muffins and 16 banana muffins. Which equation with unknown m and total give all muffins prepared?",
      choices: [
        "(3 + 9) + 16 = m, giving 28 muffins",
        "(3 × 16) + 9 = m, giving 57 muffins",
        "(3 × 9) + 16 = m, giving 43 muffins",
      ],
      correct: 2,
    },
    show: {
      prompt:
        "A library cart holds 92 paperbacks. Students check out 28 paperbacks, and the librarian stacks the remaining books evenly onto 8 shelves. How many books go on each shelf (k)?",
      choices: [
        "8 books per shelf, from (92 − 28) ÷ 8 = k",
        "15 books per shelf, from (92 + 28) ÷ 8 = k",
        "56 books per shelf, from (92 − 28) − 8 = k",
      ],
      correct: 0,
      rubric: {
        what: "solving two-step word problems with four operations, writing letter equations, and checking reasonableness",
        notYet:
          "Stops after completing only the first operation or ignores an unreasonable answer that contradicts a simple estimate.",
        partly:
          "Computes both steps accurately when guided step by step, yet needs support writing a letter equation or using rounding to judge reasonableness.",
        yes: "Identifies both steps across mixed operations, writes accurate equations using a letter for the unknown, and verifies answers with rounding-based estimates.",
      },
    },
  },

  "ccss.math.3.oa.d.9": {
    materials: "printed 10×10 addition tables, 10×10 multiplication tables, and colored highlighter strips",
    teach:
      "Addition and multiplication tables are packed with predictable patterns caused by how operations work—not by luck! Look down the 4s column of a multiplication chart: 4, 8, 12, 16, 20, 24 are all even because 4 = 2 × 2, meaning every multiple of 4 splits evenly into two equal halves. Similarly, every entry in the 6s row is double the matching entry in the 3s row because 6 × n = (3 × n) + (3 × n).",
    guided: {
      prompt:
        "Examine the 4s row of a multiplication chart: 4, 8, 12, 16, 20, 24. Why is every single multiple of 4 an even number?",
      choices: [
        "Because 4 = 2 × 2, so every multiple of 4 can be split into 2 equal groups",
        "Because every product in a multiplication chart is an even number",
        "Because 4 is smaller than 5 on the number line",
      ],
      correct: 0,
      hint: "Think about how an even number can always be shared into 2 equal addends, and notice that 4 = 2 + 2.",
    },
    practice: {
      prompt:
        "In an addition table, test pairs of odd numbers: 5 + 7 = 12, 9 + 13 = 22, and 3 + 11 = 14. What pattern always appears when you add any two odd numbers, and why?",
      choices: [
        "The sum is always odd, because both addends are odd",
        "The sum is always even, because the two leftover ones pair up to make another group of 2",
        "The sum alternates between even and odd depending on which addend is larger",
      ],
      correct: 1,
    },
    sort: {
      prompt:
        "Match each number-table pattern to the property-based reason that explains it.",
      pairs: [
        ["The 6s row doubles the 3s row", "6 × n = (3 × n) + (3 × n) by the distributive property"],
        ["Matching squares across the main diagonal are equal", "a × b = b × a by the commutative property"],
        ["Every multiple of 4 is even", "4 × n = 2 × (2 × n), making two equal groups"],
        ["Adding two even numbers gives an even sum", "Both addends pair cleanly in twos with zero leftovers"],
      ],
    },
    check: {
      prompt:
        "Compare the 3s row (3, 6, 9, 12, 15, 18) and the 6s row (6, 12, 18, 24, 30, 36) of a multiplication chart. How are matching numbers in those two rows related?",
      choices: [
        "Every number in the 6s row is 3 more than the matching number in the 3s row",
        "Every number in the 6s row is half of the matching number in the 3s row",
        "Every number in the 6s row is double the matching number in the 3s row because 6 = 3 + 3",
      ],
      correct: 2,
    },
    reteach:
      "Shade the 9s multiples on a hundred chart: 9, 18, 27, 36, 45, 54. Notice they form a clean diagonal line stepping one row down and one column left! Why? Adding 9 is identical to adding 10 (one row down) and subtracting 1 (one square left). Every step adds 1 to the tens digit and takes 1 from the ones digit, so after 54 comes 63!",
    transfer: {
      setting: "In the robotics inventory",
      prompt:
        "Parts bins are numbered by counting by 9s: 9, 18, 27, 36, 45, 54. Using the +10 − 1 rule for adding 9, what happens to the digits and which bin number comes next?",
      choices: [
        "The tens digit rises by 1 and the ones digit drops by 1, giving 63",
        "Both the tens digit and the ones digit rise by 1, giving 65",
        "The tens digit stays 5 while the ones digit rises by 9, giving 59",
      ],
      correct: 0,
    },
    show: {
      prompt:
        "Look down the 5s column of a multiplication chart: 5, 10, 15, 20, 25, 30. Why do the ones digits always alternate between 5 and 0?",
      choices: [
        "Because 5 is halfway between 1 and 9 on the chart",
        "Because every two groups of 5 compose 10, so even multiples of 5 end in 0 and odd multiples end in 5",
        "Because all odd columns in a multiplication table end only in 5 or 0",
      ],
      correct: 1,
      rubric: {
        what: "identifying arithmetic patterns in addition and multiplication tables and explaining them using properties of operations",
        notYet:
          "Lists only the next number in a sequence by guessing without naming the repeating rule or connecting it to how the operation works.",
        partly:
          "Spots and continues a table pattern accurately (such as multiples of 5 ending in 0 or 5), yet cannot explain why the pattern holds using properties.",
        yes: "Identifies and extends arithmetic patterns in addition and multiplication tables and explains why they occur using decomposing, pairing, or operation properties.",
      },
    },
  },
};
