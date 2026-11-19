/**
 * Wave 2 authored skill lessons — Math (Grade 4, 28 skills).
 *
 * Compiled into `math-g4-lessons-fall-2026.ts`
 * by `scripts/curriculum/k12-9-wave2-lesson-packs.mjs`.
 */
export const lessons = {
  // =========================================================================
  // GEOMETRY (3 skills)
  // =========================================================================

  "ccss.math.4.g.a.1": {
    materials: "a straightedge, index-card corner tester, dot grid paper, and colored pencils",
    teach:
      "Geometry names exact parts of figures so everyone can read the same diagram clearly. A point marks one exact location, a line segment connects two endpoints with a fixed length, a ray starts at one endpoint and extends forever in one direction, and a line extends forever in both directions. When two rays meet at a vertex, they form a right angle at exactly 90 degrees, an acute angle narrower than 90 degrees, or an obtuse angle wider than 90 degrees and narrower than a straight line. Two lines in the same flat plane are parallel when they stay the same distance apart and never cross, and perpendicular when they intersect to form right angles.",
    guided: {
      prompt:
        "A beam of light starts at bulb A and travels straight through point B without ever stopping. Which geometric figure models this light beam?",
      choices: [
        "Ray AB",
        "Line segment AB",
        "Perpendicular line AB",
      ],
      correct: 0,
      hint: "Look for the figure that has one starting endpoint and continues forever in one direction.",
    },
    practice: {
      prompt:
        "On a neighborhood map, Maple Street and Oak Avenue intersect to form four square 90-degree corners. Which geometric term names how these two streets meet?",
      choices: [
        "Parallel lines",
        "Acute rays",
        "Perpendicular lines",
      ],
      correct: 2,
    },
    sort: {
      prompt:
        "Match each geometric description to the exact figure or line relationship it defines.",
      pairs: [
        ["Straight path between two endpoints with a fixed length", "Line segment"],
        ["Angle narrower than a 90-degree square corner", "Acute angle"],
        ["Angle wider than 90 degrees and narrower than 180 degrees", "Obtuse angle"],
        ["Two flat-plane lines that stay an equal distance apart", "Parallel lines"],
      ],
    },
    check: {
      prompt:
        "Examine a right trapezoid with a flat top base, a longer flat bottom base, a vertical left side making two 90-degree corners, and a slanted right side. Which statement is true about this figure?",
      choices: [
        "All four sides are parallel to one another",
        "The top and bottom bases are parallel, and the vertical side is perpendicular to both",
        "The figure contains four acute angles and zero right angles",
      ],
      correct: 1,
    },
    reteach:
      "Hold the square corner of an index card directly inside each angle of a drawn figure to test its type without guessing. If both rays line up flush with the card edges, the angle is right; if the opening hides behind the card, it is acute; if the rays open wider than the card, it is obtuse. Next lay two pencils across a sheet of grid paper: along two separate grid rows they show parallel lines, while along one row and one column they cross squarely to show perpendicular lines.",
    transfer: {
      setting: "Reading a city street grid",
      prompt:
        "A transit map shows Cedar Lane running straight east-west, Pine Lane running two blocks south of Cedar Lane in the exact same direction so they never cross, and River Road cutting straight north-south across both at right angles. Which pair of streets models parallel lines?",
      choices: [
        "Cedar Lane and Pine Lane",
        "Cedar Lane and River Road",
        "Pine Lane and River Road",
      ],
      correct: 0,
    },
    show: {
      prompt:
        "In rectangle ABCD, side AB lies directly across from side DC, and side AB meets side BC at a square 90-degree corner. Which statement accurately names two geometric relationships in rectangle ABCD?",
      choices: [
        "Segment AB is perpendicular to segment DC and parallel to segment BC",
        "Angle ABC is obtuse and segment AB is a ray extending past point B",
        "Segment AB is parallel to segment DC and perpendicular to segment BC",
      ],
      correct: 2,
      rubric: {
        what: "identifying lines, segments, rays, angle types, and parallel or perpendicular sides in figures",
        notYet:
          "Confuses rays with segments or mixes up parallel lines with intersecting perpendicular lines when inspecting figures.",
        partly:
          "Identifies isolated lines and right angles accurately, yet misses parallel or perpendicular side pairs inside polygons.",
        yes: "Draws and identifies points, lines, segments, rays, acute, right, and obtuse angles, and parallel or perpendicular sides inside two-dimensional figures.",
      },
    },
  },

  "ccss.math.4.g.a.2": {
    materials: "polygon sorting cards, a right-angle corner checker, and a two-circle Venn mat",
    teach:
      "Two-dimensional shapes can be classified cleanly by checking two sets of structural clues: how their sides relate and what kinds of angles sit inside their corners. First inspect pairs of sides for parallel edges (edges that never meet) and perpendicular edges (edges meeting at 90 degrees). Next inspect the interior angles: a triangle with one 90-degree angle belongs to its own special category called a right triangle, even when it is tilted onto its slanted side. Checking both side pairs and angle types lets you sort squares, rectangles, rhombuses, trapezoids, and triangles with precision.",
    guided: {
      prompt:
        "A triangle on dot paper has interior angles measuring 90 degrees, 55 degrees, and 35 degrees. Into which triangle category does it belong?",
      choices: [
        "Obtuse triangle",
        "Right triangle",
        "Acute triangle",
      ],
      correct: 1,
      hint: "Check whether one of the three angles equals exactly 90 degrees.",
    },
    practice: {
      prompt:
        "A sorting bin is labeled 'Two pairs of parallel sides and at least one pair of perpendicular sides.' Which quadrilateral belongs inside that bin?",
      choices: [
        "A rectangle with four square corners",
        "A rhombus with two 70-degree corners and two 110-degree corners",
        "A trapezoid with only one pair of parallel edges and zero square corners",
      ],
      correct: 0,
    },
    sort: {
      prompt:
        "Match each polygon description to the exact shape category it fits.",
      pairs: [
        ["Triangle with angles of 90°, 60°, and 30°", "Right triangle"],
        ["Triangle with angles of 110°, 40°, and 30°", "Obtuse triangle"],
        ["Triangle with angles of 70°, 60°, and 50°", "Acute triangle"],
        ["Four-sided shape with two pairs of parallel sides and four right angles", "Rectangle"],
      ],
    },
    check: {
      prompt:
        "Four polygons sit inside Group A: a square, a rectangle, a right triangle, and a right trapezoid. What single geometric attribute do all four shapes in Group A share?",
      choices: [
        "Every shape has two pairs of parallel sides",
        "Every shape has only acute interior angles",
        "Every shape has at least one pair of perpendicular sides",
      ],
      correct: 2,
    },
    reteach:
      "Test every figure with a two-question checklist before placing it in a sorting group. Question 1: Slide a straightedge along opposite sides to count how many pairs of parallel sides exist — zero, one, or two. Question 2: Tuck an index-card corner into every vertex to spot any 90-degree square corners. Anytime a triangle passes the corner test at one vertex, place it straight into the right-triangle group regardless of its size or tilt.",
    transfer: {
      setting: "Designing wooden quilt tiles",
      prompt:
        "A woodworker needs triangular accent tiles that fit flush inside the 90-degree corner of a square frame without leaving any gap. Which triangle must the woodworker cut?",
      choices: [
        "A triangle whose angles measure 60°, 60°, and 60°",
        "A triangle whose angles measure 90°, 45°, and 45°",
        "A triangle whose angles measure 120°, 30°, and 30°",
      ],
      correct: 1,
    },
    show: {
      prompt:
        "Compare a tilted parallelogram with corner angles of 65°, 115°, 65°, and 115° to a square. Which sorting rule places the square inside the ring while keeping that parallelogram outside?",
      choices: [
        "Contains perpendicular adjacent sides forming right angles",
        "Contains two pairs of opposite parallel sides",
        "Contains four straight sides joined into a closed polygon",
      ],
      correct: 0,
      rubric: {
        what: "classifying two-dimensional figures by parallel sides, perpendicular sides, and angle categories",
        notYet:
          "Sorts figures only by overall appearance or orientation without testing for parallel edges or right angles.",
        partly:
          "Identifies right triangles and rectangles in standard upright positions, yet hesitates when polygons are rotated or grouped by shared rules.",
        yes: "Classifies polygons accurately by parallel and perpendicular sides and angle types, and identifies right triangles as their own category.",
      },
    },
  },

  "ccss.math.4.g.a.3": {
    materials: "paper shape cutouts, a translucent mirror strip, tracing paper, and a ruler",
    teach:
      "A line of symmetry is a straight fold line that divides a flat figure into two identical halves that match edge for edge with zero overhang. Some figures have zero lines of symmetry, such as a scalene triangle or a non-rectangular parallelogram with unequal sides. Other figures have one, two, or more: an isosceles trapezoid has 1 line of symmetry, a non-square rectangle has 2 (horizontal and vertical midlines, not its diagonals), an equilateral triangle has 3, and a square has 4. Always test a candidate fold line by folding or using a mirror strip to confirm that every corner and edge lands directly on its partner.",
    guided: {
      prompt:
        "When you fold a non-square rectangular index card along a diagonal from one corner to the opposite corner, why is that crease NOT a line of symmetry?",
      choices: [
        "Rectangles never have lines of symmetry in any direction",
        "Diagonal folds can never be lines of symmetry on any four-sided shape",
        "The two folded halves overhang each other instead of matching edge to edge",
      ],
      correct: 2,
      hint: "Picture where the free corners land when a long rectangle folds corner to corner.",
    },
    practice: {
      prompt:
        "A square floor tile has four equal sides and four 90-degree corners. How many total lines of symmetry can be drawn across this square tile?",
      choices: [
        "2 lines of symmetry",
        "4 lines of symmetry",
        "6 lines of symmetry",
      ],
      correct: 1,
    },
    sort: {
      prompt:
        "Match each two-dimensional figure to its exact number of lines of symmetry.",
      pairs: [
        ["Scalene triangle with sides 5 cm, 7 cm, and 9 cm", "0 lines of symmetry"],
        ["Isosceles trapezoid with equal slanted sides", "1 line of symmetry"],
        ["Non-square rectangle measuring 4 cm by 9 cm", "2 lines of symmetry"],
        ["Equilateral triangle with three 6 cm sides", "3 lines of symmetry"],
      ],
    },
    check: {
      prompt:
        "Inspect the straight-stroke block capital letters A, H, and Z. Which statement accurately reports the number of lines of symmetry for each letter?",
      choices: [
        "H has 2 lines of symmetry, A has 1, and Z has 0",
        "Z has 2 lines of symmetry, H has 1, and A has 0",
        "All three capital letters have exactly 1 vertical line of symmetry",
      ],
      correct: 0,
    },
    reteach:
      "Place a flat mirror strip straight across the middle of a paper cutout and look into the reflection. If the reflection recreates the exact missing half of the original shape with no extra corners sticking out, draw a dashed line along the mirror edge to mark a true line of symmetry. Rotate the mirror strip slowly around the center to check horizontal, vertical, and diagonal directions until you have counted every valid line.",
    transfer: {
      setting: "Cutting paper banners for an exhibit",
      prompt:
        "Maya folds a sheet of poster paper cleanly in half, draws one side of a leaf flush against the folded spine, and cuts along her outline before unfolding it flat. What geometric role does the folded crease play on the finished leaf?",
      choices: [
        "It marks a diagonal edge that makes the left half wider than the right half",
        "It proves the unfolded leaf has zero matching mirror sections",
        "It acts as a mirror line dividing the leaf into two congruent halves",
      ],
      correct: 2,
    },
    show: {
      prompt:
        "Consider a parallelogram whose sides measure 8 cm and 5 cm with slanted angles of 70° and 110°. How many lines of symmetry does this parallelogram have?",
      choices: [
        "2 lines of symmetry, along its vertical and horizontal midlines",
        "0 lines of symmetry, because every fold leaves corners overhanging",
        "4 lines of symmetry, matching every square and rhombus",
      ],
      correct: 1,
      rubric: {
        what: "identifying and counting lines of symmetry on two-dimensional figures",
        notYet:
          "Draws lines that merely split a figure into equal areas without checking whether the two halves mirror each other when folded.",
        partly:
          "Finds vertical or horizontal symmetry lines reliably, yet treats rectangle diagonals or parallelograms as symmetrical.",
        yes: "Identifies, draws, and counts all lines of symmetry on flat figures and explains why non-symmetrical folds leave overhanging parts.",
      },
    },
  },

  // =========================================================================
  // MEASUREMENT AND DATA (6 skills)
  // =========================================================================

  "ccss.math.4.md.a.1": {
    materials: "a meter stick, ruler, balance gram weights, and two-column conversion tables",
    teach:
      "Every measurement system connects larger units to smaller units by a steady multiplying rule. In the metric system, 1 kilometer equals 1,000 meters, 1 meter equals 100 centimeters, 1 kilogram equals 1,000 grams, and 1 liter equals 1,000 milliliters. In the customary system, 1 yard equals 3 feet, 1 foot equals 12 inches, 1 pound equals 16 ounces, and 1 hour equals 60 minutes. Because smaller units take more pieces to cover the same size, converting from a larger unit to a smaller unit always multiplies — and recording pairs in a two-column table reveals the pattern clearly.",
    guided: {
      prompt:
        "A two-column conversion table changes meters into centimeters using 1 meter = 100 centimeters. If the Meters column lists 1, 2, 3, and 4, which numbers complete the Centimeters column?",
      choices: [
        "10, 20, 30, 40",
        "100, 200, 300, 400",
        "1,000, 2,000, 3,000, 4,000",
      ],
      correct: 1,
      hint: "Multiply each number of meters by 100 because every 1 meter holds 100 centimeters.",
    },
    practice: {
      prompt:
        "One pound equals 16 ounces. A baker sets a 5-pound sack of whole-wheat flour on the counter. How many ounces of flour are inside that sack?",
      choices: [
        "21 ounces",
        "60 ounces",
        "80 ounces",
      ],
      correct: 2,
    },
    sort: {
      prompt:
        "Match each larger-unit measurement to its equivalent amount in the smaller unit.",
      pairs: [
        ["3 kilometers in meters", "3,000 meters"],
        ["4 feet in inches", "48 inches"],
        ["2 liters in milliliters", "2,000 milliliters"],
        ["3 hours in minutes", "180 minutes"],
      ],
    },
    check: {
      prompt:
        "Look at four metric length units ordered from largest to smallest: kilometer, meter, centimeter, millimeter. Which comparison between two of these units is accurate?",
      choices: [
        "1 meter is 100 times as long as 1 centimeter",
        "1 kilometer is 10 times as long as 1 meter",
        "1 centimeter is 100 times as long as 1 millimeter",
      ],
      correct: 0,
    },
    reteach:
      "Picture holding one real benchmark for each unit: a meter stick is about the width of a classroom door, while a centimeter is about the width of your pinky fingernail. It takes 100 fingernails lined up end to end to match one door width! Write the one-unit rule at the top of your two-column table (such as 1 lb = 16 oz), then multiply each larger-unit entry by that exact conversion number to fill every row.",
    transfer: {
      setting: "Packing gear for a camping trip",
      prompt:
        "A backpack contains a 4-kilogram tent and 650 grams of trail mix. Using 1 kilogram = 1,000 grams, what is the combined mass of both items in grams?",
      choices: [
        "1,050 grams",
        "4,650 grams",
        "4,065 grams",
      ],
      correct: 1,
    },
    show: {
      prompt:
        "A conversion table lists Yards in the left column as 2, 5, and 8. Using 1 yard = 3 feet, which list completes the Feet column?",
      choices: [
        "6, 15, 24",
        "5, 8, 11",
        "24, 60, 96",
      ],
      correct: 0,
      rubric: {
        what: "comparing unit sizes within one system and converting larger units to smaller units in tables",
        notYet:
          "Adds the conversion factor instead of multiplying or mixes up metric and customary equivalences.",
        partly:
          "Completes single-step conversions for familiar units like feet to inches, yet makes errors on multi-row tables or larger factors like 16 or 60.",
        yes: "Orders relative unit sizes accurately within one measurement system and completes larger-to-smaller conversion tables with exact multiplication.",
      },
    },
  },

  "ccss.math.4.md.a.2": {
    materials: "open number lines, metric rulers, play bills and coins, and fraction strips",
    teach:
      "Measurement story problems often combine two steps: converting units so everything shares one scale, and then adding, subtracting, multiplying, or dividing with whole numbers, fractions, or decimals. For example, if a 2-liter pitcher loses 650 mL and 450 mL, first trade 2 liters for 2,000 milliliters, combine 650 + 450 = 1,100 mL poured out, and subtract 2,000 - 1,100 = 900 mL remaining. Sketching a quick labeled number line keeps time jumps, money change, liquid volumes, and mixed-number distances organized from start to finish.",
    guided: {
      prompt:
        "A watering can starts full with 2 liters of water. Noah pours 650 milliliters onto tomato seedlings and 450 milliliters onto basil plants. How many milliliters remain in the can?",
      choices: [
        "1,100 milliliters",
        "1,350 milliliters",
        "900 milliliters",
      ],
      correct: 2,
      hint: "Convert 2 liters to 2,000 milliliters first, then subtract both poured amounts.",
    },
    practice: {
      prompt:
        "Elena begins piano practice at 3:40 PM and practices for 1 hour and 35 minutes. What time does her practice session end?",
      choices: [
        "5:15 PM",
        "4:75 PM",
        "5:05 PM",
      ],
      correct: 0,
    },
    sort: {
      prompt:
        "Match each measurement calculation to its exact answer with units.",
      pairs: [
        ["$5.00 minus a $2.75 sketchbook", "$2.25"],
        ["3 feet 5 inches converted to inches", "41 inches"],
        ["2 1/2 hours converted to minutes", "150 minutes"],
        ["4.5 meters minus 1.8 meters", "2.7 meters"],
      ],
    },
    check: {
      prompt:
        "A cross-country runner jogs 1 3/4 miles in the morning and 2 2/4 miles in the afternoon. What is the runner's total distance for the day?",
      choices: [
        "3 5/8 miles",
        "4 1/4 miles",
        "3 1/4 miles",
      ],
      correct: 1,
    },
    reteach:
      "Draw an open number line whenever a measurement story crosses a whole unit like a full hour, a dollar, or a meter. For elapsed time from 3:40 PM plus 1 hour 35 minutes, hop 1 hour to 4:40 PM, hop 20 minutes to land cleanly on 5:00 PM, and hop the leftover 15 minutes to 5:15 PM. Breaking each jump at friendly whole units prevents 60-minute or 100-cent regrouping slips.",
    transfer: {
      setting: "At the neighborhood farmers market",
      prompt:
        "Marcus picks up a basket of apples for $4.50 and a jar of honey for $3.75, then hands the cashier a $10.00 bill. How much change should Marcus receive?",
      choices: [
        "$2.25",
        "$8.25",
        "$1.75",
      ],
      correct: 2,
    },
    show: {
      prompt:
        "A carpenter cuts two shelves from a wooden plank measuring 3 meters long. One shelf is 125 centimeters and the second shelf is 140 centimeters. How many centimeters of plank remain unused?",
      choices: [
        "265 centimeters",
        "35 centimeters",
        "65 centimeters",
      ],
      correct: 1,
      rubric: {
        what: "solving multi-step measurement story problems involving conversions, fractions, and decimals",
        notYet:
          "Combines numbers that carry different units without converting to a shared measurement scale first.",
        partly:
          "Converts units cleanly in the first step, yet stops after finding an intermediate total instead of answering the final question.",
        yes: "Converts units when needed, models measurement stories accurately across distance, time, volume, mass, and money, and labels answers with exact units.",
      },
    },
  },

  "ccss.math.4.md.a.3": {
    materials: "centimeter grid paper, square tiles, and formula reference cards",
    teach:
      "Two formulas solve almost every rectangle measurement problem, and choosing the right one depends on what the question covers. Area measures the flat space inside a rectangle in square units using Area = length × width (A = l × w). Perimeter measures the total distance around the outer border in linear units using Perimeter = 2 × length + 2 × width, or P = 2 × (l + w). When you already know the area or perimeter plus one side, work backward: divide area by the known side, or subtract twice the known side from the perimeter and divide the rest by 2.",
    guided: {
      prompt:
        "A rectangular community garden bed is 9 meters long and 4 meters wide. How many meters of wooden edging are needed to frame its outer border?",
      choices: [
        "26 meters",
        "36 meters",
        "13 meters",
      ],
      correct: 0,
      hint: "An outer border measures perimeter: add all four sides, or compute 2 × (9 + 4).",
    },
    practice: {
      prompt:
        "A rectangular hallway rug covers an area of 72 square feet and measures 9 feet in length. What is the width of the rug?",
      choices: [
        "63 feet",
        "8 feet",
        "27 feet",
      ],
      correct: 1,
    },
    sort: {
      prompt:
        "Match each rectangle problem to its exact area, perimeter, or missing side length.",
      pairs: [
        ["Flat space inside a 7 m by 5 m garden", "35 square meters"],
        ["Outer fence around a 7 m by 5 m garden", "24 meters"],
        ["Width of a 48 sq m room that is 8 m long", "6 meters"],
        ["Length of a 30 m border whose width is 6 m", "9 meters"],
      ],
    },
    check: {
      prompt:
        "A rectangular poster has a perimeter of 44 inches and a width of 8 inches. What is the length of the poster?",
      choices: [
        "36 inches",
        "18 inches",
        "14 inches",
      ],
      correct: 2,
    },
    reteach:
      "Sketch the rectangle and write its known numbers right beside the edges or inside the middle. Put area numbers inside the box because area counts interior tiles, and put side lengths along all four outside edges so you never forget the opposite matching sides! For a perimeter of 44 inches and width 8 inches, label both short sides 8 (total 16), subtract 44 - 16 = 28 for the two long sides together, and split 28 in half to get 14 inches for each long side.",
    transfer: {
      setting: "Planning a classroom bulletin board",
      prompt:
        "Ms. Diaz covers a rectangular bulletin board measuring 6 feet by 4 feet with colored backing paper, then staples trim around all four edges. How much backing paper and how much trim does she need?",
      choices: [
        "24 square feet of backing paper and 20 feet of trim",
        "20 square feet of backing paper and 24 feet of trim",
        "10 square feet of backing paper and 24 feet of trim",
      ],
      correct: 0,
    },
    show: {
      prompt:
        "A rectangular school courtyard has a perimeter of 60 yards and a length of 18 yards. What is the area of the courtyard?",
      choices: [
        "756 square yards",
        "144 square yards",
        "216 square yards",
      ],
      correct: 2,
      rubric: {
        what: "applying rectangle area and perimeter formulas including solving for unknown dimensions",
        notYet:
          "Swaps area and perimeter formulas or forgets to account for both pairs of opposite sides in perimeter problems.",
        partly:
          "Computes area and perimeter directly when both sides are given, yet needs support working backward to find an unknown side length.",
        yes: "Selects and applies the rectangle area and perimeter formulas accurately, including finding unknown dimensions and solving two-step problems.",
      },
    },
  },

  "ccss.math.4.md.b.4": {
    materials: "fraction rulers marked in eighths, line-plot templates, and adhesive dot markers",
    teach:
      "A line plot organizes measurement data along a fraction number line where every X stands for one measured item. When measurements mix halves, fourths, and eighths, divide each whole inch into 8 equal tick marks and rename fractions into eighths so every point lands in the right spot: 1/4 = 2/8, 1/2 = 4/8, and 3/4 = 6/8. Once all X marks are plotted, you can answer fraction questions right from the graph — such as finding the spread from shortest to longest by subtracting the smallest marked value from the largest, or adding several marked measurements together.",
    guided: {
      prompt:
        "A science class plots six ribbon lengths in inches: 1 1/8, 1 3/8, 1 3/8, 1 5/8, 1 7/8, and 2 1/8. What is the difference between the longest and shortest ribbons?",
      choices: [
        "1 2/8 inches",
        "6/8 inch",
        "1 inch",
      ],
      correct: 2,
      hint: "Find the largest and smallest plotted values on the line (2 1/8 and 1 1/8) and subtract.",
    },
    practice: {
      prompt:
        "A line plot displays twig lengths in inches with marks at 2 1/4 (two marks), 2 1/2 (three marks), and 2 7/8 (one mark). How much longer is the longest twig than one of the shortest twigs?",
      choices: [
        "3/8 inch",
        "5/8 inch",
        "6/8 inch",
      ],
      correct: 1,
    },
    sort: {
      prompt:
        "Match each fraction line-plot task to its exact value in eighths of an inch.",
      pairs: [
        ["Equivalent eighths mark for 1/4 inch", "2/8 inch"],
        ["Equivalent eighths mark for 3/4 inch", "6/8 inch"],
        ["Difference between 1 5/8 in and 1 1/8 in", "4/8 inch"],
        ["Combined length of 3/8 in and 2/8 in", "5/8 inch"],
      ],
    },
    check: {
      prompt:
        "A line plot shows the weights of four mineral samples in pounds: 3/8, 5/8, 5/8, and 7/8. What is the combined weight of all four samples?",
      choices: [
        "2 4/8 pounds",
        "1 7/8 pounds",
        "2 2/8 pounds",
      ],
      correct: 0,
    },
    reteach:
      "Before plotting or computing on an eighths line plot, label every tick mark between two whole numbers in eighths: 1/8, 2/8 (also 1/4), 3/8, 4/8 (also 1/2), 5/8, 6/8 (also 3/4), 7/8. Count the number of X marks stacked over a tick carefully — two X marks at 4 3/8 mean you add 4 3/8 twice! Counting eighths spaces directly between two ticks on the line also gives an instant check on subtraction.",
    transfer: {
      setting: "Measuring rain gauge records",
      prompt:
        "Over five spring days, a rain gauge line plot records rainfall in inches at 1/4, 3/8, 3/8, 1/2, and 5/8. What is the combined rainfall from the two wettest days?",
      choices: [
        "1 1/8 inches",
        "7/8 inch",
        "1 3/8 inches",
      ],
      correct: 0,
    },
    show: {
      prompt:
        "A line plot of pencil lengths shows X marks at 4 1/8 (one mark), 4 3/8 (two marks), 4 3/4 (one mark), and 5 1/8 (one mark). What is the total length when the two pencils measuring 4 3/8 inches are placed end to end?",
      choices: [
        "8 3/8 inches",
        "8 6/8 inches",
        "9 1/8 inches",
      ],
      correct: 1,
      rubric: {
        what: "interpreting line plots in halves, fourths, and eighths to solve fraction addition and subtraction problems",
        notYet:
          "Counts only the number of X marks instead of their fraction values, or subtracts halves and fourths without renaming to eighths.",
        partly:
          "Locates eighths values accurately on the line plot, yet misses repeated X marks or equivalent fourths and halves when computing totals.",
        yes: "Plots and reads measurements in halves, fourths, and eighths accurately and solves addition and subtraction questions from the data.",
      },
    },
  },

  "ccss.math.4.md.c.5": {
    materials: "360-degree circle fraction wheels, hinged angle straws, and clear protractors",
    teach:
      "An angle is formed where two rays share one common endpoint called the vertex, and its measure tells how wide the turn is between those rays — never how long the rays are drawn. Place the vertex at the exact center of a circle split into 360 equal tiny wedges: turning through 1/360 of the circle measures 1 degree (1°). An angle that turns through n of those one-degree wedges measures n degrees. That is why a quarter turn (1/4 of a circle) is 90°, a half turn (1/2 of a circle) is 180°, a three-quarter turn is 270°, and a full turn all the way around is 360°.",
    guided: {
      prompt:
        "A circle centered at an angle's vertex is split into 360 equal one-degree wedges. If the angle turns through 45 of those wedges, what is its angle measure?",
      choices: [
        "45 degrees",
        "315 degrees",
        "90 degrees",
      ],
      correct: 0,
      hint: "Each 1/360 wedge of the circle equals 1 degree, so count how many wedges the turn sweeps through.",
    },
    practice: {
      prompt:
        "Angle P is drawn with short 2-inch rays that open through 1/4 of a circle. Angle Q is drawn with long 8-inch rays that also open through 1/4 of a circle. How do their angle measures compare?",
      choices: [
        "Angle Q has a greater measure because its rays stretch four times farther",
        "Angle P measures 45 degrees because shorter rays enclose less space",
        "Both angles measure 90 degrees because angle size depends only on the turn",
      ],
      correct: 2,
    },
    sort: {
      prompt:
        "Match each fraction of a full circle turn to its exact measure in degrees.",
      pairs: [
        ["1/360 of a full circle turn", "1 degree"],
        ["1/4 of a full circle turn", "90 degrees"],
        ["1/2 of a full circle turn", "180 degrees"],
        ["3/4 of a full circle turn", "270 degrees"],
      ],
    },
    check: {
      prompt:
        "A game spinner starts pointing straight north and turns clockwise through 1/6 of a full circle. Through how many degrees did the pointer turn?",
      choices: [
        "36 degrees",
        "60 degrees",
        "90 degrees",
      ],
      correct: 1,
    },
    reteach:
      "Pin two colored paper strips together at one end to build a turning angle model right over a circle wheel. Hold the bottom strip steady and swing the top strip halfway around so both strips form one flat straight line — that half-circle turn is 180°. Now trim the paper strips shorter with scissors without moving the hinge: the strips got shorter, yet the opening between them stayed the exact same 180° turn.",
    transfer: {
      setting: "Reading an analog clock face",
      prompt:
        "The minute hand on a round classroom clock moves from 12 straight down to 6, tracing exactly half of the circle around the center pin. How many one-degree angles did the minute hand sweep through?",
      choices: [
        "60 one-degree angles",
        "180 one-degree angles",
        "360 one-degree angles",
      ],
      correct: 1,
    },
    show: {
      prompt:
        "A ray centered inside a circle turns through 1/12 of a full rotation from its starting ray. What is the angle measure, and why?",
      choices: [
        "12 degrees, because the denominator of the fraction names the degree count",
        "45 degrees, because every acute turn smaller than a quarter circle is half of 90",
        "30 degrees, because dividing 360 one-degree turns into 12 equal parts gives 30 each",
      ],
      correct: 2,
      rubric: {
        what: "explaining angle measure as a turn in one-degree parts of a 360-degree circle",
        notYet:
          "Judges angle size by how long the drawn rays appear rather than by the fraction of a circular turn.",
        partly:
          "Identifies benchmark turns like 90° and 180°, yet hesitates when converting other unit fractions of 360° into degrees.",
        yes: "Explains angles as turns between two rays sharing a vertex, links 1° to 1/360 of a circle, and calculates degree measures from fractional circle turns.",
      },
    },
  },

  "ccss.math.4.md.c.7": {
    materials: "paper angle wedges, clear protractors, and labeled angle decomposition diagrams",
    teach:
      "Angle measures work just like lengths on a ruler: they are additive. When a larger angle is split by an interior ray into two or more non-overlapping pieces, the measure of the whole angle equals the sum of its parts. That means you can find a missing angle on a diagram without a protractor by writing an equation with a letter for the unknown. Watch closely for hidden benchmark totals too — a square corner mark always tells you the parts add to 90°, and rays forming a straight line always add to 180°.",
    guided: {
      prompt:
        "A 90-degree right angle is split by an interior ray into two non-overlapping parts. One part measures 34 degrees. What is the measure of the unknown angle x?",
      choices: [
        "66 degrees",
        "56 degrees",
        "124 degrees",
      ],
      correct: 1,
      hint: "Write 34 + x = 90 and subtract 34 from 90 carefully.",
    },
    practice: {
      prompt:
        "Three non-overlapping angles share a vertex along a 180-degree straight line. Two of the angles measure 45 degrees and 70 degrees. What is the measure of the third angle?",
      choices: [
        "65 degrees",
        "115 degrees",
        "75 degrees",
      ],
      correct: 0,
    },
    sort: {
      prompt:
        "Match each decomposed angle diagram to its exact missing or combined measure.",
      pairs: [
        ["Unknown part of a 90° right angle beside a 28° angle", "62 degrees"],
        ["Whole angle formed by joining a 47° part and a 38° part", "85 degrees"],
        ["Unknown part of a 180° straight line beside a 132° angle", "48 degrees"],
        ["Unknown part of a 125° angle beside a 53° angle", "72 degrees"],
      ],
    },
    check: {
      prompt:
        "An angle measuring 142 degrees is split into two non-overlapping angles, and one of those angles measures 65 degrees. Which equation and solution find the unknown angle m?",
      choices: [
        "142 + 65 = m, so m = 207 degrees",
        "65 + m = 180, so m = 115 degrees",
        "65 + m = 142, so m = 77 degrees",
      ],
      correct: 2,
    },
    reteach:
      "Draw a part-part-whole bar model right underneath the angle diagram so the relationship pops off the page. Place the total opening (such as 90°, 142°, or 180°) across the top bar, and write the known piece and the unknown letter in the boxes underneath. Whenever the total bar is given and one piece is missing, subtract the known piece from the total; whenever the pieces are given and the total is missing, add the pieces together.",
    transfer: {
      setting: "Adjusting a solar panel tilt",
      prompt:
        "A technician tilts a solar panel 25 degrees upward from a flat roof, then increases the tilt by another 18 degrees for winter sunlight. What is the total angle between the roof and the panel now?",
      choices: [
        "7 degrees",
        "137 degrees",
        "43 degrees",
      ],
      correct: 2,
    },
    show: {
      prompt:
        "A classroom door opens 118 degrees away from its closed wall position along a flat 180-degree straight baseboard. How many degrees remain between the open door and the wall on the opposite side?",
      choices: [
        "62 degrees",
        "72 degrees",
        "28 degrees",
      ],
      correct: 0,
      rubric: {
        what: "solving unknown-angle problems using the additive nature of angle measure",
        notYet:
          "Adds the whole and part together instead of subtracting, or overlooks 90-degree and 180-degree straight-line totals.",
        partly:
          "Finds missing angles when the total is explicitly printed, yet needs prompting to recognize right-angle or straight-angle totals on diagrams.",
        yes: "Writes and solves addition and subtraction equations accurately to find unknown angles in decomposed diagrams, including 90° and 180° totals.",
      },
    },
  },

  // =========================================================================
  // NUMBER AND OPERATIONS IN BASE TEN (5 skills)
  // =========================================================================

  "ccss.math.4.nbt.a.1": {
    materials: "base-ten blocks, place-value charts to hundred-thousands, and digit cards",
    teach:
      "Our base-ten number system runs on one powerful rule: every place-value column is worth 10 times as much as the column immediately to its right. Ten ones bundle into 1 ten, ten tens bundle into 1 hundred, ten hundreds bundle into 1 thousand, and ten thousands bundle into 1 ten-thousand. Because of this pattern, when the same digit appears in neighboring places — such as the two 6s in 6,640 — the left 6 (6,000) is always 10 times the value of the right 6 (600), and dividing 6,000 by 600 equals 10.",
    guided: {
      prompt:
        "Compare the two 6s in the number 6,640. How does the value of the 6 in the thousands place compare to the value of the 6 in the hundreds place?",
      choices: [
        "6,000 is 10 times as great as 600",
        "6,000 is 100 times as great as 600",
        "Both 6s represent the exact same value of 6",
      ],
      correct: 0,
      hint: "Move one column left on a place-value chart: each single step left multiplies value by 10.",
    },
    practice: {
      prompt:
        "In the number 48,820, how does the value of the 8 in the thousands place relate to the value of the 8 in the hundreds place?",
      choices: [
        "The thousands-place 8 is worth 2 times the hundreds-place 8",
        "The thousands-place 8 is worth 10 times the hundreds-place 8",
        "The thousands-place 8 is worth 1,000 times the hundreds-place 8",
      ],
      correct: 1,
    },
    sort: {
      prompt:
        "Match each place-value expression or description to its exact numerical value.",
      pairs: [
        ["10 × 400", "4,000"],
        ["70,000 ÷ 7,000", "10"],
        ["Value of the digit 5 in 52,300", "50,000"],
        ["Value of the digit 5 in 25,300", "5,000"],
      ],
    },
    check: {
      prompt:
        "Which whole number contains a digit 9 whose value is 10 times the value of the 9 in 3,924?",
      choices: [
        "4,192",
        "91,305",
        "29,410",
      ],
      correct: 2,
    },
    reteach:
      "Slide a single digit card one column to the left on a place-value chart and drop a zero into the empty space behind it. Put 7 in the tens column (70), slide it one column left into the hundreds column (700), and notice that 10 bundles of 70 make 700. Slide it one more column left into thousands (7,000), and 10 bundles of 700 make 7,000 — every single column hop left multiplies the digit's value by 10.",
    transfer: {
      setting: "Counting tickets at a school fair",
      prompt:
        "Raffle tickets are packed in bundles of 10, 100, and 1,000. Grade 4 sold 3,000 tickets and Grade 3 sold 300 tickets. How many times as many tickets did Grade 4 sell compared to Grade 3?",
      choices: [
        "100 times as many",
        "3 times as many",
        "10 times as many",
      ],
      correct: 2,
    },
    show: {
      prompt:
        "Compare the value of the digit 4 in 450,000 and in 45,000. Which equation shows the relationship between those two values?",
      choices: [
        "400,000 ÷ 4,000 = 10",
        "400,000 ÷ 40,000 = 10",
        "40,000 × 100 = 400,000",
      ],
      correct: 1,
      rubric: {
        what: "explaining that each place in a multi-digit whole number is ten times the place to its right",
        notYet:
          "States that identical digits in neighboring columns hold the same value or add 10 instead of multiplying by 10.",
        partly:
          "Identifies the place values of both digits individually, yet hesitates when writing the ten-times multiplication or division relationship.",
        yes: "Demonstrates and explains that shifting a digit one place left multiplies its value by 10 across numbers up to one million.",
      },
    },
  },

  "ccss.math.4.nbt.a.2": {
    materials: "period-grouped place-value charts, expanded-form arrow cards, and comparison symbol cards",
    teach:
      "Large whole numbers become straightforward to read and write when you group digits into three-digit periods separated by a comma: the thousands period on the left and the ones period on the right. Every multi-digit number can be shown in three equivalent ways — standard base-ten numerals (74,309), word form (seventy-four thousand, three hundred nine), and expanded form (70,000 + 4,000 + 300 + 9), keeping track of every zero placeholder. To compare two large numbers, line up their places vertically and scan from the greatest place on the left until you hit the first column where the digits differ, then record >, =, or <.",
    guided: {
      prompt:
        "Which standard base-ten numeral equals the expanded form 70,000 + 4,000 + 300 + 9?",
      choices: [
        "74,390",
        "74,309",
        "704,309",
      ],
      correct: 1,
      hint: "Check each column from ten-thousands down to ones; notice there are zero tens.",
    },
    practice: {
      prompt:
        "How is the number name 'three hundred six thousand, four hundred twenty' written in standard base-ten numerals?",
      choices: [
        "360,420",
        "306,042",
        "306,420",
      ],
      correct: 2,
    },
    sort: {
      prompt:
        "Match each expanded form or word form to its exact standard base-ten numeral.",
      pairs: [
        ["80,000 + 5,000 + 60 + 2", "85,062"],
        ["Eighty-five thousand, six hundred two", "85,602"],
        ["800,000 + 5,000 + 600 + 2", "805,602"],
        ["80,000 + 500 + 60 + 2", "80,562"],
      ],
    },
    check: {
      prompt:
        "Compare 458,209 and 458,092 by checking place values from left to right. Which statement is true?",
      choices: [
        "458,209 > 458,092",
        "458,209 < 458,092",
        "458,209 = 458,092",
      ],
      correct: 0,
    },
    reteach:
      "Draw six labeled blank slots with a comma in the middle (___,___) before writing any large number from words or expanded form. Fill the thousands period before the comma first, then fill the ones period after the comma, placing a 0 in every untouched slot so digits never slide out of place. When comparing two numbers, stack them directly one above the other so their commas align, then uncover one column at a time from left to right.",
    transfer: {
      setting: "Comparing stadium attendance figures",
      prompt:
        "Two regional sports parks logged annual attendance: Oakridge Park welcomed 214,085 visitors, and Cedar Park welcomed 214,805 visitors. Which comparison accurately relates their attendance?",
      choices: [
        "214,085 < 214,805, because 0 hundreds is less than 8 hundreds",
        "214,085 > 214,805, because 85 is greater than 05",
        "214,085 = 214,805, because both figures contain the exact same digits",
      ],
      correct: 0,
    },
    show: {
      prompt:
        "Which expanded form represents two hundred nine thousand, seventy-four?",
      choices: [
        "200,000 + 90,000 + 70 + 4",
        "200,000 + 9,000 + 700 + 4",
        "200,000 + 9,000 + 70 + 4",
      ],
      correct: 2,
      rubric: {
        what: "converting multi-digit numbers among standard, word, and expanded forms and comparing by place value",
        notYet:
          "Drops zero placeholders when converting forms or compares rightmost digits instead of scanning from the greatest place.",
        partly:
          "Reads and writes numbers without interior zeros cleanly, yet slips when zero placeholders appear in ten-thousands, hundreds, or tens.",
        yes: "Moves fluently among standard numerals, word form, and expanded form and compares multi-digit numbers accurately place by place using >, =, or <.",
      },
    },
  },

  "ccss.math.4.nbt.a.3": {
    materials: "open number lines, place-value highlighters, and midpoint benchmark strips",
    teach:
      "Rounding replaces an exact multi-digit number with the closest benchmark value in a chosen place, such as the nearest thousand or ten thousand. First identify the target place and name the two benchmark numbers your value sits between — for example, 36,482 sits between 36,000 and 37,000 with midpoint 36,500. Next check the deciding digit one column to the right: if it is 4 or less, keep the target digit and change all digits to its right to zeros; if it is 5 or greater, increase the target digit by 1 (regrouping if it rolls past 9) and change all digits to its right to zeros.",
    guided: {
      prompt:
        "Round 36,482 to the nearest thousand. Between which two thousands does 36,482 sit, and which thousand is closer?",
      choices: [
        "Between 36,000 and 37,000; rounds to 37,000",
        "Between 30,000 and 40,000; rounds to 40,000",
        "Between 36,000 and 37,000; rounds to 36,000",
      ],
      correct: 2,
      hint: "Compare 36,482 to the halfway mark 36,500 by inspecting the hundreds digit 4.",
    },
    practice: {
      prompt:
        "What is 487,615 rounded to the nearest ten thousand?",
      choices: [
        "490,000",
        "480,000",
        "500,000",
      ],
      correct: 0,
    },
    sort: {
      prompt:
        "Match each multi-digit rounding instruction to its exact rounded benchmark.",
      pairs: [
        ["54,720 rounded to the nearest thousand", "55,000"],
        ["54,720 rounded to the nearest ten thousand", "50,000"],
        ["54,720 rounded to the nearest hundred", "54,700"],
        ["54,750 rounded to the nearest hundred", "54,800"],
      ],
    },
    check: {
      prompt:
        "A science museum recorded 129,840 visitors during the year. What is 129,840 rounded to the nearest thousand?",
      choices: [
        "129,000",
        "130,000",
        "120,000",
      ],
      correct: 1,
    },
    reteach:
      "Sketch a vertical number line whenever a number sits near a 9 that might roll over, like rounding 129,840 to the nearest thousand. Count how many whole thousands are in 129,840: there are 129 thousands (129,000) at the bottom and 130 thousands (130,000) at the top, with 129,500 right in the middle. Since 129,840 climbs well above 129,500, it lands much closer to 130,000.",
    transfer: {
      setting: "Estimating city library books",
      prompt:
        "A city library network owns 643,290 books and prints its collection size rounded to the nearest hundred thousand on an informational poster. Which number should the poster display?",
      choices: [
        "640,000 books",
        "600,000 books",
        "700,000 books",
      ],
      correct: 1,
    },
    show: {
      prompt:
        "Which whole number rounds to 80,000 when rounded to the nearest ten thousand AND rounds to 76,000 when rounded to the nearest thousand?",
      choices: [
        "76,340",
        "75,340",
        "84,610",
      ],
      correct: 0,
      rubric: {
        what: "rounding multi-digit whole numbers to any specified place using place-value reasoning",
        notYet:
          "Rounds only to the leftmost digit regardless of the requested place or leaves nonzero trailing digits after rounding.",
        partly:
          "Rounds cleanly when no regrouping occurs, yet hesitates on midpoint 5s or numbers containing 9s that roll over into the next place.",
        yes: "Identifies bounding benchmarks and deciding digits to round multi-digit whole numbers accurately to any named place.",
      },
    },
  },

  "ccss.math.4.nbt.b.5": {
    materials: "grid-paper area-model mats, base-ten sketches, and partial-products recording sheets",
    teach:
      "An area model breaks big multiplication problems into easy place-value rectangles whose areas add together to form the full product. For a multi-digit by one-digit product like 4 × 326, expand 326 into 300 + 20 + 6, find each rectangle (1,200, 80, and 24), and sum them to get 1,304. For a two-digit by two-digit product like 24 × 37, expand both factors into tens and ones (20 + 4 across the top and 30 + 7 down the side), compute all four partial products (600, 140, 120, and 28), and add them cleanly to reach 888.",
    guided: {
      prompt:
        "To solve 4 × 326 with an area model, break 326 into 300 + 20 + 6 and multiply each part by 4. Which sum of partial products equals 4 × 326?",
      choices: [
        "1,200 + 80 + 24 = 1,284",
        "1,200 + 80 + 24 = 1,304",
        "120 + 80 + 24 = 224",
      ],
      correct: 1,
      hint: "Add the three partial products carefully: 1,200 + 80 is 1,280, then add 24 more.",
    },
    practice: {
      prompt:
        "Use an area model or partial products to compute 24 × 37. What is the exact product?",
      choices: [
        "888",
        "628",
        "868",
      ],
      correct: 0,
    },
    sort: {
      prompt:
        "Match each box in the four-part area model for 36 × 42 to its exact partial product.",
      pairs: [
        ["30 × 40 (tens times tens)", "1,200"],
        ["30 × 2 (tens times ones)", "60"],
        ["6 × 40 (ones times tens)", "240"],
        ["6 × 2 (ones times ones)", "12"],
      ],
    },
    check: {
      prompt:
        "A supply warehouse stacks 6 pallets, and each pallet carries 1,425 hardcover books. How many books are stacked on all 6 pallets?",
      choices: [
        "6,450 books",
        "8,550 books",
        "8,450 books",
      ],
      correct: 1,
    },
    reteach:
      "Always draw all four compartments of the window box when multiplying two two-digit numbers so you never drop the two middle cross-products! For 24 × 37, label the top columns 20 and 4 and the side rows 30 and 7. Multiply tens × tens (600), tens × ones (140), ones × tens (120), and ones × ones (28), then stack all four partial products with ones aligned before adding.",
    transfer: {
      setting: "Setting up an auditorium for band night",
      prompt:
        "A school custodian arranges 28 rows of folding chairs with 35 chairs in every row for the spring concert. How many chairs are set up altogether?",
      choices: [
        "640 chairs",
        "940 chairs",
        "980 chairs",
      ],
      correct: 2,
    },
    show: {
      prompt:
        "A student partitions 43 × 26 into four area-model boxes containing 800, 240, 60, and 18. Which multiplication equation gives the complete product?",
      choices: [
        "43 × 26 = 1,118",
        "43 × 26 = 1,018",
        "43 × 26 = 818",
      ],
      correct: 0,
      rubric: {
        what: "multiplying up to four-digit by one-digit numbers and two two-digit numbers with models and partial products",
        notYet:
          "Multiplies only tens by tens and ones by ones in two-digit multiplication, omitting the two cross partial products.",
        partly:
          "Computes individual partial products accurately on an area model, yet makes place-value zero or regrouping errors when adding them.",
        yes: "Multiplies up to four-digit by one-digit and two-digit by two-digit numbers accurately using area models or partial products and connects each box to written equations.",
      },
    },
  },

  "ccss.math.4.nbt.b.6": {
    materials: "partial-quotients area mats, base-ten place-value disks, and multiplication-check frames",
    teach:
      "Division asks how many equal groups of the divisor fit inside a large dividend — and whether any leftover amount remains. Using partial quotients or an area model, subtract friendly multiples of the divisor in chunks: for 435 ÷ 6, subtract 70 groups of 6 (420) to leave 15, then subtract 2 more groups of 6 (12) to leave 3, giving quotient 72 remainder 3. Notice two vital checks on every division problem: the remainder must always be strictly smaller than the divisor, and (divisor × quotient) + remainder must equal the exact starting dividend.",
    guided: {
      prompt:
        "Divide 97 by 4 using partial quotients: subtract 20 groups of 4 (80) to leave 17, then subtract 4 more groups of 4 (16). What are the quotient and remainder?",
      choices: [
        "23 remainder 5",
        "21 remainder 1",
        "24 remainder 1",
      ],
      correct: 2,
      hint: "Add your partial groups (20 + 4) for the quotient and find 17 - 16 for the remainder.",
    },
    practice: {
      prompt:
        "Use an area model or partial quotients to divide 435 by 6. What is the exact result?",
      choices: [
        "71 remainder 9",
        "72 remainder 3",
        "70 remainder 5",
      ],
      correct: 1,
    },
    sort: {
      prompt:
        "Match each division problem to its exact quotient and remainder.",
      pairs: [
        ["85 ÷ 4", "21 R1"],
        ["130 ÷ 5", "26 R0"],
        ["155 ÷ 6", "25 R5"],
        ["249 ÷ 8", "31 R1"],
      ],
    },
    check: {
      prompt:
        "Divide 1,247 by 3. Which multiplication-plus-remainder equation verifies the exact quotient and remainder?",
      choices: [
        "(3 × 415) + 1 = 1,247",
        "(3 × 412) + 2 = 1,247",
        "(3 × 415) + 2 = 1,247",
      ],
      correct: 2,
    },
    reteach:
      "Build a quick 'friendly multiples' side list for your divisor before dividing — for divisor 5, jot down 5 × 10 = 50, 5 × 100 = 500, and 5 × 500 = 2,500. Peel off the largest friendly chunk that fits inside the dividend, record the chunk's group count on the side, and repeat until the leftover number is smaller than the divisor. Finally, add the side counts carefully (keeping hundreds, tens, and ones aligned so no zero disappears) and check by multiplying back.",
    transfer: {
      setting: "Packing apples into gift boxes",
      prompt:
        "An orchard harvests 318 crisp apples and packs exactly 8 apples into each gift box. How many full boxes can the orchard pack, and how many apples remain unpacked?",
      choices: [
        "39 full boxes with 6 apples left over",
        "38 full boxes with 14 apples left over",
        "40 full boxes with 2 apples left over",
      ],
      correct: 0,
    },
    show: {
      prompt:
        "A school prints 2,534 event flyers to divide equally among 5 classrooms, leaving any extra flyers in the front office. How many flyers does each classroom receive, and how many remain for the office?",
      choices: [
        "56 flyers per classroom and 4 in the office",
        "506 flyers per classroom and 4 in the office",
        "507 flyers per classroom and 1 in the office",
      ],
      correct: 1,
      rubric: {
        what: "dividing up to four-digit dividends by one-digit divisors with quotients and remainders",
        notYet:
          "Stops dividing while the remainder is still equal to or greater than the divisor, or drops zero place-holders in the quotient.",
        partly:
          "Computes partial quotients accurately for two-digit dividends, yet makes subtraction or alignment errors with three- and four-digit dividends.",
        yes: "Divides up to four-digit numbers by one-digit divisors accurately using models or partial quotients, records remainders smaller than the divisor, and verifies with multiplication.",
      },
    },
  },

  // =========================================================================
  // NUMBER AND OPERATIONS — FRACTIONS & DECIMALS (10 skills)
  // =========================================================================

  "ccss.math.4.nf.b.3": {
    materials: "color-coded fraction strips, fraction circle pieces, and dry-erase number lines",
    teach:
      "Every fraction a/b with numerator greater than 1 is built by joining a copies of the unit fraction 1/b of the same whole. When two fractions share the same denominator, their pieces are the exact same size — like 3/8 and 4/8 on an eighths bar. To add like-denominator fractions, join the pieces by adding the numerators while keeping the denominator unchanged (3/8 + 4/8 = 7/8). To subtract like-denominator fractions, remove pieces of that same size by subtracting the numerators while keeping the denominator unchanged.",
    guided: {
      prompt:
        "On a fraction bar split into 8 equal parts, 3 parts are shaded blue and 4 more parts are shaded green. Which equation shows the total fraction shaded?",
      choices: [
        "3/8 + 4/8 = 7/8",
        "3/8 + 4/8 = 7/16",
        "3/8 + 4/8 = 1/8",
      ],
      correct: 0,
      hint: "Each piece stays one eighth of the whole bar, so add only the counts of eighths on top.",
    },
    practice: {
      prompt:
        "A glass pitcher holds 9/10 of a liter of lemonade. Friends pour out 4/10 of a liter into cups. What fraction of a liter stays inside the pitcher?",
      choices: [
        "5/0 liter",
        "13/10 liter",
        "5/10 liter",
      ],
      correct: 2,
    },
    sort: {
      prompt:
        "Match each like-denominator addition or subtraction expression to its exact result.",
      pairs: [
        ["2/6 + 3/6", "5/6"],
        ["11/12 - 5/12", "6/12"],
        ["4/5 + 3/5", "7/5"],
        ["9/8 - 2/8", "7/8"],
      ],
    },
    check: {
      prompt:
        "Why does 5/6 + 2/6 equal 7/6 rather than 7/12?",
      choices: [
        "Each piece remains a sixth of the whole, so joining 5 sixths and 2 sixths makes 7 sixths",
        "You double the denominator only when the numerator grows larger than the denominator",
        "You add 5 and 2 to both the numerator and the denominator before writing sixths",
      ],
      correct: 0,
    },
    reteach:
      "Read denominators out loud as unit words instead of bottom digits: say '5 sixths plus 2 sixths' the exact same way you say '5 apples plus 2 apples.' Just as 5 apples + 2 apples equals 7 apples (not 7 double-apples), 5 sixths + 2 sixths equals 7 sixths (7/6). Laying physical sixths tiles end to end on a desk shows immediately that every tile keeps its sixth-size shape.",
    transfer: {
      setting: "Sharing a trail map during a hike",
      prompt:
        "A nature loop is marked off in twelfths of a mile. Hikers walk 5/12 mile to a wooden footbridge and then walk 6/12 mile farther to the overlook. How far have they hiked in total?",
      choices: [
        "11/24 mile",
        "11/12 mile",
        "1/12 mile",
      ],
      correct: 1,
    },
    show: {
      prompt:
        "A mixing bowl contains 11/8 cups of rolled oats, and a baker scoops out 5/8 cup for muffins. How much oatmeal remains in the bowl?",
      choices: [
        "16/8 cups",
        "6/16 cup",
        "6/8 cup",
      ],
      correct: 2,
      rubric: {
        what: "adding and subtracting fractions with like denominators as joining and separating unit-fraction parts",
        notYet:
          "Adds or subtracts denominators along with numerators, producing answers like 7/16 or 5/0.",
        partly:
          "Adds like-denominator fractions under 1 whole accurately, yet hesitates on subtraction or sums greater than 1.",
        yes: "Adds and subtracts like-denominator fractions accurately by joining or separating same-sized parts of the same whole and explaining why the denominator stays fixed.",
      },
    },
  },

  "ccss.math.4.nf.b.3b": {
    materials: "fraction bars, colored linking cubes, and fraction-bond recording mats",
    teach:
      "Just as a whole number like 7 can be broken apart as 4 + 3 or 2 + 2 + 3, any fraction can be decomposed into sums of smaller fractions with the same denominator in more than one way. For instance, 7/8 equals 4/8 + 3/8, 2/8 + 2/8 + 3/8, or seven unit fractions 1/8 added together. When a fraction is greater than 1, such as 9/6, pulling out one whole first (6/6 + 3/6) makes it easy to see that 9/6 equals 1 whole and 3/6 more.",
    guided: {
      prompt:
        "Which pair of equations BOTH show accurate decompositions of 7/8 into fractions with denominator 8?",
      choices: [
        "4/8 + 3/8 = 7/8 and 3/4 + 4/4 = 7/8",
        "5/8 + 3/8 = 7/8 and 1/8 + 6/8 = 7/8",
        "4/8 + 3/8 = 7/8 and 2/8 + 2/8 + 3/8 = 7/8",
      ],
      correct: 2,
      hint: "Keep every denominator equal to 8 and check that each group of numerators totals exactly 7.",
    },
    practice: {
      prompt:
        "A fraction bar model represents 9/6. Which sum splits 9/6 into one whole written as sixths plus the leftover sixths?",
      choices: [
        "6/6 + 3/6",
        "6/6 + 9/6",
        "3/6 + 3/6 + 2/6",
      ],
      correct: 0,
    },
    sort: {
      prompt:
        "Match each fraction decomposition to the single fraction it equals.",
      pairs: [
        ["1/5 + 1/5 + 1/5 + 1/5", "4/5"],
        ["2/5 + 2/5", "4/5"],
        ["5/5 + 2/5", "7/5"],
        ["3/5 + 3/5 + 1/5", "7/5"],
      ],
    },
    check: {
      prompt:
        "Which decomposition rewrites 11/4 as whole-number chunks of fourths plus the remaining fourths?",
      choices: [
        "4/4 + 4/4 + 3/4",
        "4/4 + 3/4 + 3/4",
        "4/4 + 4/4 + 4/4",
      ],
      correct: 0,
    },
    reteach:
      "Snap together a train of identical cubes where each cube stands for one unit fraction — for 11/4, snap 11 cubes where every 4 cubes equal one whole bar. Break the train apart at any spot you choose: snapping off two 4-cube wholes leaves 3 cubes, giving 4/4 + 4/4 + 3/4 = 11/4. Breaking the same 11 cubes into 5 cubes, 4 cubes, and 2 cubes shows another valid split: 5/4 + 4/4 + 2/4 = 11/4.",
    transfer: {
      setting: "Measuring dry ingredients with scoop spoons",
      prompt:
        "A cornbread recipe calls for 5/4 cups of cornmeal, and your drawer holds only a 1/4-cup scoop and a 2/4-cup scoop. Which combination measures exactly 5/4 cups?",
      choices: [
        "Two 2/4-cup scoops and two 1/4-cup scoops",
        "Two 2/4-cup scoops and one 1/4-cup scoop",
        "One 2/4-cup scoop and two 1/4-cup scoops",
      ],
      correct: 1,
    },
    show: {
      prompt:
        "Which equation does NOT accurately decompose the fraction 10/12?",
      choices: [
        "5/12 + 5/12 = 10/12",
        "6/12 + 3/12 + 1/12 = 10/12",
        "4/12 + 4/12 + 3/12 = 10/12",
      ],
      correct: 2,
      rubric: {
        what: "decomposing fractions into sums of same-denominator fractions in multiple ways",
        notYet:
          "Changes the denominator when splitting a fraction or produces numerators that do not sum to the original numerator.",
        partly:
          "Writes a unit-fraction sum cleanly, yet struggles to create a second decomposition or separate wholes from fractions greater than 1.",
        yes: "Decomposes fractions less than and greater than 1 into sums of same-denominator fractions in multiple ways and justifies each equation with a model.",
      },
    },
  },

  "ccss.math.4.nf.b.3c": {
    materials: "fraction circles with whole-unit frames, dry-erase boards, and fraction number lines",
    teach:
      "Mixed numbers combine a whole number and a fraction, such as 2 3/5. To add mixed numbers with like denominators, add the wholes and add the fraction parts — and if the fraction sum reaches or passes one whole (like 3/5 + 4/5 = 7/5), trade 5/5 for 1 extra whole to rename 3 7/5 as 4 2/5. When subtracting mixed numbers whose second fraction is larger (like 4 1/6 - 2 5/6), either trade 1 whole for 6/6 so 4 1/6 becomes 3 7/6, or rewrite both mixed numbers as equivalent fractions (25/6 - 17/6 = 8/6 = 1 2/6).",
    guided: {
      prompt:
        "Add 2 3/5 + 1 4/5. After adding the wholes to get 3 and the fifths to get 7/5, rename 7/5 as 1 2/5. What is the final sum?",
      choices: [
        "4 2/5",
        "3 7/10",
        "3 2/5",
      ],
      correct: 0,
      hint: "Combine the 3 wholes with the 1 2/5 you got from renaming 7/5.",
    },
    practice: {
      prompt:
        "Find 4 1/6 - 2 5/6 by regrouping 1 whole from 4 into 6/6 so 4 1/6 becomes 3 7/6. What is the exact difference?",
      choices: [
        "2 4/6",
        "1 2/6",
        "2 2/6",
      ],
      correct: 1,
    },
    sort: {
      prompt:
        "Match each mixed-number addition or subtraction expression to its exact result.",
      pairs: [
        ["3 2/4 + 1 3/4", "5 1/4"],
        ["5 1/4 - 2 3/4", "2 2/4"],
        ["4 5/8 - 1 7/8", "2 6/8"],
        ["1 6/8 + 2 5/8", "4 3/8"],
      ],
    },
    check: {
      prompt:
        "Subtract 6 - 2 3/8 by rewriting 6 as 5 8/8 first. What is the difference?",
      choices: [
        "4 3/8",
        "3 5/8",
        "4 5/8",
      ],
      correct: 1,
    },
    reteach:
      "Lay whole fraction circles beside cut pieces on the desk when a subtraction problem needs regrouping, such as 4 1/6 - 2 5/6. You cannot take 5 sixths from just 1 sixth, so swap one of your 4 whole circles for six 1/6 wedges! Now you clearly see 3 whole circles and 7 sixths sitting on the table — remove 2 whole circles and 5 sixths, and 1 whole circle plus 2 sixths remain.",
    transfer: {
      setting: "Measuring wood for a birdhouse",
      prompt:
        "A cedar board measures 5 2/8 feet long. Liam saws off a 2 5/8-foot piece for the birdhouse roof. How much of the cedar board is left?",
      choices: [
        "3 3/8 feet",
        "3 5/8 feet",
        "2 5/8 feet",
      ],
      correct: 2,
    },
    show: {
      prompt:
        "A hiker covered 3 7/10 miles on Saturday and 2 6/10 miles on Sunday. What total distance did the hiker walk across both days?",
      choices: [
        "6 3/10 miles",
        "5 3/10 miles",
        "5 13/20 miles",
      ],
      correct: 0,
      rubric: {
        what: "adding and subtracting mixed numbers with like denominators including regrouping",
        notYet:
          "Subtracts the smaller fraction from the larger fraction regardless of order (reversing top and bottom) or forgets to add carried wholes.",
        partly:
          "Computes mixed-number sums and differences without regrouping accurately, yet misses renaming when trading 1 whole for b/b.",
        yes: "Adds and subtracts mixed numbers with like denominators accurately by regrouping wholes and fraction parts or converting to equivalent fractions.",
      },
    },
  },

  "ccss.math.4.nf.b.3d": {
    materials: "fraction bar models, tape-diagram templates, and colored pencils",
    teach:
      "Solving fraction story problems starts by checking that all fractions refer to the exact same whole, such as the same pan, garden bed, or gallon jug. Next decide whether the story joins parts together (addition), removes a part or compares two amounts (subtraction), or needs two steps in a row. Sketch a labeled fraction bar, write the matching like-denominator equation, and always state your final answer with the unit from the story, like '4/8 of a pan.'",
    guided: {
      prompt:
        "Clara started with 7/8 of a pan of cornbread. Her family ate 3/8 of that same pan at dinner. Which equation and answer show how much cornbread remains?",
      choices: [
        "7/8 + 3/8 = 10/8 of a pan",
        "7/8 - 3/8 = 4/8 of a pan",
        "7/8 - 3/8 = 4/0 of a pan",
      ],
      correct: 1,
      hint: "Eating part of the pan removes eighths from 7/8 while the size of each piece stays eighths.",
    },
    practice: {
      prompt:
        "A gardener planted 2/6 of a flower bed with marigolds and 3/6 of the same flower bed with zinnias. What fraction of the flower bed is still unplanted?",
      choices: [
        "5/6 of the flower bed",
        "5/12 of the flower bed",
        "1/6 of the flower bed",
      ],
      correct: 2,
    },
    sort: {
      prompt:
        "Match each fraction story situation to its exact answer with units.",
      pairs: [
        ["Joining 3/10 m and 4/10 m of copper wire", "7/10 meter"],
        ["Scooping 5/12 cup from an 11/12 cup bag", "6/12 cup"],
        ["How much more 7/8 gal is than 2/8 gal", "5/8 gallon"],
        ["Combining 4/6 lb and 5/6 lb of clay", "9/6 pounds"],
      ],
    },
    check: {
      prompt:
        "Devon reads 4/10 of his novel on Tuesday and 5/10 of the same novel on Wednesday. What fraction of the novel has Devon read across those two days?",
      choices: [
        "9/20 of the novel",
        "1/10 of the novel",
        "9/10 of the novel",
      ],
      correct: 2,
    },
    reteach:
      "Draw one full bar cut into the story's denominator pieces — for a flower bed in sixths, draw 6 equal boxes to represent 6/6 (the whole bed). Shade 2 boxes yellow for marigolds and 3 boxes red for zinnias; looking straight at the bar shows 5 boxes shaded and exactly 1 unshaded box (1/6) remaining. Seeing the whole bar prevents stopping halfway through a two-step problem.",
    transfer: {
      setting: "Mixing paint for a hallway mural",
      prompt:
        "An art crew pours 5/8 gallon of blue paint and 6/8 gallon of white paint into one mixing bucket, then scoops out 3/8 gallon into roller trays. How much paint remains in the mixing bucket?",
      choices: [
        "8/8 gallon, or 1 whole gallon",
        "14/8 gallons",
        "2/8 gallon",
      ],
      correct: 0,
    },
    show: {
      prompt:
        "A granola recipe calls for 7/12 cup of chopped walnuts and 4/12 cup of chopped pecans. How much more walnuts than pecans does the recipe require?",
      choices: [
        "11/12 cup more walnuts",
        "3/12 cup more walnuts",
        "3/24 cup more walnuts",
      ],
      correct: 1,
      rubric: {
        what: "solving word problems adding and subtracting like-denominator fractions referring to the same whole",
        notYet:
          "Adds when a story asks to remove or compare fractions, or adds denominators alongside numerators when writing equations.",
        partly:
          "Solves one-step joining stories accurately, yet stops early on two-step 'what fraction is left' problems.",
        yes: "Models and solves one- and two-step fraction story problems accurately with like denominators and states each answer with its unit.",
      },
    },
  },

  "ccss.math.4.nf.b.4a": {
    materials: "unit-fraction tiles, fraction number lines, and repeated-addition equation cards",
    teach:
      "Just as 5 × 1 = 5 means five copies of 1, any fraction a/b can be written as a whole number multiplied by its unit fraction 1/b. Look at 5/4: on a number line marked in fourths, it takes 5 equal hops of 1/4 from zero to land on 5/4, so 5/4 = 1/4 + 1/4 + 1/4 + 1/4 + 1/4 = 5 × 1/4. The whole number tells how many copies you have, while the denominator b stays unchanged because it names the size of each single unit piece.",
    guided: {
      prompt:
        "A number line shows 7 equal jumps of length 1/4 starting from 0. Which multiplication equation matches the landing point?",
      choices: [
        "7 × 1/4 = 7/4",
        "4 × 1/7 = 4/7",
        "7 × 1/4 = 7/28",
      ],
      correct: 0,
      hint: "Count 7 copies of the unit piece 1/4; the piece size stays fourths.",
    },
    practice: {
      prompt:
        "How can the fraction 9/5 be written as a whole number multiplied by a unit fraction?",
      choices: [
        "5 × 1/9",
        "9 × 5/5",
        "9 × 1/5",
      ],
      correct: 2,
    },
    sort: {
      prompt:
        "Match each fraction description or repeated sum to its multiplication by a unit fraction.",
      pairs: [
        ["1/6 + 1/6 + 1/6 + 1/6 + 1/6", "5 × 1/6"],
        ["8 copies of one third", "8 × 1/3"],
        ["Fraction 11/8 as a multiple of eighths", "11 × 1/8"],
        ["3/10 written as copies of one tenth", "3 × 1/10"],
      ],
    },
    check: {
      prompt:
        "Look at the equation 6 × 1/8 = 6/8. Why does the denominator stay 8 instead of multiplying to 48?",
      choices: [
        "You only multiply denominators when the whole number is larger than 8",
        "The 8 names the size of each unit piece, and multiplying by 6 counts 6 eighth-sized pieces",
        "The 6 and 8 are added first before dividing the denominator by 6",
      ],
      correct: 1,
    },
    reteach:
      "Line up 5 separate 1/4 fraction tiles on your desk and count them aloud as you touch each tile: 'one fourth, two fourths, three fourths, four fourths, five fourths.' Write the matching repeated addition (1/4 + 1/4 + 1/4 + 1/4 + 1/4), then turn the 5 equal groups into multiplication: 5 × 1/4 = 5/4. Notice that every tile stayed a quarter-sized piece the entire time.",
    transfer: {
      setting: "Portioning fruit for snack bags",
      prompt:
        "A track coach prepares 5 snack cups by scooping 1/3 cup of blueberries into each cup. Which equation shows the total amount of blueberries used?",
      choices: [
        "3 × 1/5 = 3/5 cups",
        "5 × 1/3 = 5/3 cups",
        "5 × 1/3 = 5/15 cups",
      ],
      correct: 1,
    },
    show: {
      prompt:
        "Which fraction is a multiple of 1/12 that equals 10 × 1/12?",
      choices: [
        "10/12",
        "10/120",
        "12/10",
      ],
      correct: 0,
      rubric: {
        what: "representing any fraction a/b as a whole-number multiple of the unit fraction 1/b",
        notYet:
          "Multiplies both numerator and denominator by the whole number or swaps the numerator and denominator positions.",
        partly:
          "Writes unit-fraction multiplications for fractions less than 1, yet hesitates when the fraction is greater than 1 whole.",
        yes: "Represents fractions less than and greater than 1 as whole-number multiples of their unit fractions using models and equations.",
      },
    },
  },

  "ccss.math.4.nf.b.4b": {
    materials: "fraction bars, number-line hop templates, and associative-grouping cards",
    teach:
      "Once you see a fraction as copies of its unit fraction, multiplying any whole number by any fraction follows immediately. Take 4 × 2/3: each 2/3 is 2 copies of 1/3, so 4 groups of 2/3 give (4 × 2) copies of 1/3, which is 8 × 1/3 = 8/3. In general, n × (a/b) = (n × a)/b. Multiply the whole number by the numerator to count the total unit pieces, keep the denominator unchanged, and rename as a mixed number when helpful.",
    guided: {
      prompt:
        "Rewrite 4 × 2/3 as a multiple of the unit fraction 1/3, and name the resulting product.",
      choices: [
        "6 × 1/3 = 6/3",
        "8 × 1/3 = 8/3",
        "8 × 1/12 = 8/12",
      ],
      correct: 1,
      hint: "Four groups of 2 thirds give 4 × 2 = 8 thirds in all.",
    },
    practice: {
      prompt:
        "Compute the product 5 × 3/8 and write your answer as a fraction.",
      choices: [
        "15/8",
        "15/40",
        "8/8",
      ],
      correct: 0,
    },
    sort: {
      prompt:
        "Match each whole-number-by-fraction multiplication expression to its exact product.",
      pairs: [
        ["3 × 4/5", "12/5"],
        ["6 × 2/7", "12/7"],
        ["4 × 3/10", "12/10"],
        ["2 × 5/6", "10/6"],
      ],
    },
    check: {
      prompt:
        "Which unit-fraction multiplication expression has the exact same value as 6 × 3/4?",
      choices: [
        "9 × 1/4",
        "18 × 1/24",
        "18 × 1/4",
      ],
      correct: 2,
    },
    reteach:
      "Show 3 × 2/5 on a number line marked in fifths by drawing 3 big arcs, each spanning 2 fifths: hop from 0 to 2/5, from 2/5 to 4/5, and from 4/5 to 6/5. Count every single fifth inside your three arcs — there are 6 fifths total (6 × 1/5 = 6/5). Seeing the arcs jump by 2 fifths makes clear why you multiply 3 × 2 on top while the fifths scale stays fixed.",
    transfer: {
      setting: "Cutting ribbon for science fair badges",
      prompt:
        "A science teacher cuts 7 badge ribbons, each measuring 2/5 meter long. Written as a mixed number, what total length of ribbon did the teacher cut?",
      choices: [
        "1 4/5 meters",
        "2 2/5 meters",
        "2 4/5 meters",
      ],
      correct: 2,
    },
    show: {
      prompt:
        "Between which two consecutive whole numbers does the product 5 × 3/4 sit on a number line?",
      choices: [
        "Between 2 and 3",
        "Between 3 and 4",
        "Between 4 and 5",
      ],
      correct: 1,
      rubric: {
        what: "multiplying a whole number by any fraction using unit-fraction multiples and (n × a)/b",
        notYet:
          "Multiplies the denominator by the whole number as well, or adds the whole number to the numerator instead of multiplying.",
        partly:
          "Computes (n × a)/b accurately for simple products, yet struggles to rewrite the product as a unit-fraction multiple or locate it between whole numbers.",
        yes: "Multiplies whole numbers by fractions accurately, explains n × (a/b) as (n × a) copies of 1/b, and renames products as mixed numbers when appropriate.",
      },
    },
  },

  "ccss.math.4.nf.b.4c": {
    materials: "measuring-cup models, fraction tape diagrams, and recipe problem cards",
    teach:
      "Whenever a story repeats the exact same fractional amount several times — like 3 batches that each call for 3/4 cup of milk, or 5 days of practicing 3/4 hour — multiplication finds the total cleanly. Draw a tape diagram showing one box for each equal group, label each box with the fraction, and multiply the number of groups by the fraction: 3 × 3/4 = 9/4. Finally, interpret your improper fraction back in the story's real-world context by renaming 9/4 cups as 2 1/4 cups, and deciding whether a shopper must round up to whole containers.",
    guided: {
      prompt:
        "Each batch of oatmeal muffins requires 3/4 cup of milk. Priya bakes 3 batches for a club breakfast. How much milk does she need altogether?",
      choices: [
        "6/4 cups, or 1 2/4 cups",
        "9/12 cup",
        "9/4 cups, or 2 1/4 cups",
      ],
      correct: 2,
      hint: "Multiply 3 × 3/4 to count the total fourths, then trade every 4/4 for 1 whole cup.",
    },
    practice: {
      prompt:
        "Six teammates each drink 2/3 cup of orange juice after soccer practice. How many whole cups of juice did the six teammates drink altogether?",
      choices: [
        "3 whole cups",
        "4 whole cups",
        "12/18 cup",
      ],
      correct: 1,
    },
    sort: {
      prompt:
        "Match each repeated-fraction story scenario to its exact total as a fraction.",
      pairs: [
        ["4 trail laps of 3/8 mile each", "12/8 miles"],
        ["5 servings of 2/6 cup each", "10/6 cups"],
        ["3 wood boards of 5/4 feet each", "15/4 feet"],
        ["6 spice packets of 3/10 pound each", "18/10 pounds"],
      ],
    },
    check: {
      prompt:
        "A puppy eats 3/5 cup of kibble twice a day for 4 days, making 8 meals in all. How much kibble does the puppy eat across those 4 days?",
      choices: [
        "24/5 cups, or 4 4/5 cups",
        "12/5 cups, or 2 2/5 cups",
        "24/40 cup",
      ],
      correct: 0,
    },
    reteach:
      "Draw one measuring cup divided into equal slices for each group in the story, and shade the fraction inside every cup. For 6 teammates each drinking 2/3 cup, shade 2 thirds inside 6 drawn cups — count 12 shaded thirds total. Group every 3 shaded thirds into 1 full cup (3, 6, 9, 12), and you see right away that 12/3 equals exactly 4 full cups with none left over.",
    transfer: {
      setting: "Stocking supplies for an art workshop",
      prompt:
        "Each student at a weaving workshop needs 5/6 yard of wool yarn, and 5 students attend. Because the craft store sells yarn only in whole-yard skeins, how many whole yards must the teacher purchase?",
      choices: [
        "5 yards, because 25/6 equals 4 1/6 yards",
        "4 yards, because 25/6 equals 4 1/6 yards",
        "3 yards, because 15/6 equals 2 3/6 yards",
      ],
      correct: 0,
    },
    show: {
      prompt:
        "Every day for 5 days, Omar practices his violin for 3/4 hour. How many hours does Omar practice across the 5 days?",
      choices: [
        "2 3/4 hours",
        "4 1/4 hours",
        "3 3/4 hours",
      ],
      correct: 2,
      rubric: {
        what: "solving real-world story problems by multiplying a fraction by a whole number and interpreting mixed numbers",
        notYet:
          "Adds the whole number and numerator instead of multiplying, or cannot identify the repeated fraction amount in the story.",
        partly:
          "Calculates the improper fraction product correctly, yet hesitates when converting to mixed numbers or rounding up for whole-unit purchases.",
        yes: "Models and solves repeated-fraction stories accurately using multiplication and interprets mixed-number answers sensibly in context.",
      },
    },
  },

  "ccss.math.4.nf.c.5": {
    materials: "10-by-10 hundredths grids, base-ten flats and rods, and play dimes and pennies",
    teach:
      "Tenths and hundredths connect cleanly because cutting every tenth into 10 equal smaller parts creates hundredths: 1/10 = 10/100. To rewrite any tenths fraction as hundredths, multiply both numerator and denominator by 10 — so 4/10 becomes 40/100 and 7/10 becomes 70/100. That renaming step lets you add a tenths fraction and a hundredths fraction right away: to find 3/10 + 27/100, rename 3/10 as 30/100, then add 30/100 + 27/100 = 57/100.",
    guided: {
      prompt:
        "On a 10-by-10 hundredths grid, 4 full vertical columns are shaded to show 4/10. How is that exact shaded amount written as hundredths?",
      choices: [
        "4/100",
        "40/100",
        "14/100",
      ],
      correct: 1,
      hint: "Each full column holds 10 tiny squares, so multiply 4 columns by 10 squares per column.",
    },
    practice: {
      prompt:
        "Add 3/10 + 27/100 by first renaming 3/10 as an equivalent fraction in hundredths. What is the exact sum?",
      choices: [
        "30/110",
        "57/100",
        "30/100",
      ],
      correct: 1,
    },
    sort: {
      prompt:
        "Match each tenths-plus-hundredths addition expression to its exact sum in hundredths.",
      pairs: [
        ["6/10 + 9/100", "69/100"],
        ["7/10 + 23/100", "93/100"],
        ["4/10 + 50/100", "90/100"],
        ["8/10 + 15/100", "95/100"],
      ],
    },
    check: {
      prompt:
        "Compute the sum 5/10 + 64/100. Which answer represents this total?",
      choices: [
        "69/100",
        "564/100",
        "114/100, or 1 14/100",
      ],
      correct: 2,
    },
    reteach:
      "Think of a full dollar as 1 whole: every dime is 1/10 of a dollar (worth 10 cents) and every penny is 1/100 of a dollar (worth 1 cent). To add 3/10 + 27/100, lay out 3 dimes and 27 pennies! Trade your 3 dimes for 30 pennies so every coin is the same size, then combine 30 pennies + 27 pennies = 57 pennies, which is 57/100.",
    transfer: {
      setting: "Counting dimes and pennies as parts of a dollar",
      prompt:
        "One dime equals 1/10 of a dollar and one penny equals 1/100 of a dollar. Tessa pulls 7 dimes and 8 pennies from her jacket pocket. What fraction of a dollar does Tessa have?",
      choices: [
        "78/100 of a dollar",
        "15/100 of a dollar",
        "87/100 of a dollar",
      ],
      correct: 0,
    },
    show: {
      prompt:
        "Which equation accurately renames tenths as hundredths to find the sum?",
      choices: [
        "9/10 + 7/100 = 16/100",
        "9/10 + 7/100 = 16/110",
        "9/10 + 7/100 = 97/100",
      ],
      correct: 2,
      rubric: {
        what: "rewriting tenths as equivalent hundredths and adding fractions with denominators 10 and 100",
        notYet:
          "Adds numerators directly without renaming tenths to hundredths (e.g., 9/10 + 7/100 = 16/100 or 16/110).",
        partly:
          "Renames single tenths fractions to hundredths on a grid, yet slips when sums exceed 100/100 or when the hundredths numerator is a single digit.",
        yes: "Rewrites tenths as equivalent hundredths reliably and adds tenths and hundredths accurately using grids, money models, and equations.",
      },
    },
  },

  "ccss.math.4.nf.c.6": {
    materials: "decimal place-value charts, hundredths grids, and zoom-in decimal number lines",
    teach:
      "Decimal notation is a compact base-ten way to write fractions with denominators 10 or 100. The decimal point separates whole numbers on the left from fractional parts on the right: the first column after the point holds tenths (1/10 = 0.1) and the second column holds hundredths (1/100 = 0.01). Always watch zero placeholders carefully: 8/10 is 0.8 (eight tenths), whereas 8/100 has zero tenths and eight hundredths, written 0.08. On a number line marked in tenths, each tenth splits into 10 tiny hundredths ticks so 0.64 sits 4 tiny ticks past 0.6.",
    guided: {
      prompt:
        "How is the fraction 8/100 written in decimal notation?",
      choices: [
        "0.8",
        "8.00",
        "0.08",
      ],
      correct: 2,
      hint: "Put 0 in the tenths place and 8 in the hundredths place so the 8 sits two columns right of the decimal point.",
    },
    practice: {
      prompt:
        "On a number line labeled in tenths from 0 to 1, a point is placed 4 tiny hundredths ticks past 0.6. Which decimal and fraction pair names that location?",
      choices: [
        "0.46 and 46/100",
        "6.4 and 64/10",
        "0.64 and 64/100",
      ],
      correct: 2,
    },
    sort: {
      prompt:
        "Match each fraction or mixed number to its exact decimal notation.",
      pairs: [
        ["3/10", "0.3"],
        ["3/100", "0.03"],
        ["37/100", "0.37"],
        ["1 3/100", "1.03"],
      ],
    },
    check: {
      prompt:
        "An athlete's standing long jump measures 2 9/100 meters. How should the coach enter this length as a decimal?",
      choices: [
        "2.09 meters",
        "2.9 meters",
        "20.9 meters",
      ],
      correct: 0,
    },
    reteach:
      "Write every tenths or hundredths fraction into a three-column chart labeled Ones | . | Tenths | Hundredths before writing the decimal alone. For 2 9/100, drop 2 into Ones and 9 into Hundredths — notice the Tenths column sits empty, so fill that empty slot with a 0 to read 2.09! Reading the decimal aloud by its last place name ('two and nine hundredths') confirms it matches 2 9/100 word for word.",
    transfer: {
      setting: "Measuring rainfall in a science notebook",
      prompt:
        "A school weather station collects 45/100 inch of rain overnight and logs the amount in decimal form on a spreadsheet. Which entry matches 45/100 inch?",
      choices: [
        "4.5 inches",
        "0.45 inch",
        "0.045 inch",
      ],
      correct: 1,
    },
    show: {
      prompt:
        "Between which two tenths on a number line does the decimal 0.83 lie, and which tenth is it closer to?",
      choices: [
        "Between 0.8 and 0.9, closer to 0.8",
        "Between 0.8 and 0.9, closer to 0.9",
        "Between 0.08 and 0.09, closer to 0.08",
      ],
      correct: 0,
      rubric: {
        what: "translating tenths and hundredths between fraction and decimal notation and locating decimals on a number line",
        notYet:
          "Writes single-digit hundredths like 8/100 as 0.8 without a tenths zero placeholder, or places decimals left of the point.",
        partly:
          "Converts two-digit hundredths like 0.64 accurately, yet hesitates with mixed numbers containing zero tenths or locating hundredths on number lines.",
        yes: "Converts tenths and hundredths fluently between fraction and decimal notation (including zero placeholders) and locates decimals accurately on number lines.",
      },
    },
  },

  "ccss.math.4.nf.c.7": {
    materials: "matched-size hundredths grids, decimal place-value strips, and >, =, < cards",
    teach:
      "Comparing two decimals to hundredths starts with two ground rules: first make sure both decimals refer to the exact same-sized whole, and then compare place values from left to right — ones first, then tenths, then hundredths. A longer decimal is not automatically larger! Look at 0.4 versus 0.38: because 0.4 equals 40 hundredths (0.40) and 0.38 equals 38 hundredths, 0.4 > 0.38 even though 0.38 shows more digits. Trailing zeros after the last nonzero decimal digit change only the unit cut, never the value, so 0.7 = 0.70.",
    guided: {
      prompt:
        "Compare 0.4 and 0.38 shaded on two identical hundredths grids. Which comparison statement is true?",
      choices: [
        "0.4 > 0.38, because 40 hundredths is greater than 38 hundredths",
        "0.4 < 0.38, because 4 is less than 38",
        "0.4 = 0.38, because both decimals represent less than half",
      ],
      correct: 0,
      hint: "Rename 0.4 as 0.40 so both numbers are compared in hundredths on matching grids.",
    },
    practice: {
      prompt:
        "Both decimals below refer to the exact same whole. Which comparison statement is true?",
      choices: [
        "0.70 = 0.7",
        "0.07 = 0.7",
        "0.70 > 0.7",
      ],
      correct: 0,
    },
    sort: {
      prompt:
        "Match each pair of decimals (referring to the same whole) to the exact comparison statement.",
      pairs: [
        ["0.6 and 0.59", "0.6 > 0.59"],
        ["0.25 and 0.52", "0.25 < 0.52"],
        ["0.8 and 0.80", "0.8 = 0.80"],
        ["0.09 and 0.1", "0.09 < 0.1"],
      ],
    },
    check: {
      prompt:
        "Nadia shaded 0.5 of a small index card, while Tariq shaded 0.3 of a giant poster board. Nadia claims her shaded region must cover more area because 0.5 > 0.3. Why is Nadia's conclusion not valid?",
      choices: [
        "You can never compare decimals unless both have two digits after the decimal point",
        "Decimal comparisons are valid only when both decimals refer to the same-sized whole",
        "0.3 is always larger than 0.5 whenever the whole is a rectangle",
      ],
      correct: 1,
    },
    reteach:
      "Rewrite both decimals as money amounts of one full dollar whenever one has tenths and the other has hundredths. Compare 0.4 and 0.38 as $0.40 versus $0.38, or compare 0.09 and 0.1 as $0.09 versus $0.10! Seeing forty cents beside thirty-eight cents makes it unmistakable that 4 tenths beats 3 tenths and 8 hundredths.",
    transfer: {
      setting: "Comparing long-jump scores at field day",
      prompt:
        "Four fourth graders jump from the exact same takeoff board: Maya jumps 2.45 m, Leo jumps 2.5 m, Sam jumps 2.09 m, and Aria jumps 2.48 m. Which student jumped the farthest?",
      choices: [
        "Aria with 2.48 meters",
        "Sam with 2.09 meters",
        "Leo with 2.5 meters",
      ],
      correct: 2,
    },
    show: {
      prompt:
        "Order these three decimals from LEAST to GREATEST, assuming all refer to the same whole: 0.62, 0.7, 0.08.",
      choices: [
        "0.7, 0.08, 0.62",
        "0.08, 0.62, 0.7",
        "0.08, 0.7, 0.62",
      ],
      correct: 1,
      rubric: {
        what: "comparing decimals to hundredths by place value and checking that both refer to the same whole",
        notYet:
          "Treats decimals with more digits as automatically larger (e.g., claiming 0.38 > 0.4) or ignores whether the wholes match.",
        partly:
          "Compares two hundredths decimals accurately, yet hesitates when comparing a tenth to a hundredth or checking same-whole fairness.",
        yes: "Compares and orders decimals to hundredths accurately using place value or models, records >, =, or <, and verifies that compared decimals share the same whole.",
      },
    },
  },

  // =========================================================================
  // OPERATIONS AND ALGEBRAIC THINKING (4 skills)
  // =========================================================================

  "ccss.math.4.oa.a.1": {
    materials: "linking-cube comparison trains, bar-model strips, and equation matching cards",
    teach:
      "A multiplication equation does more than count equal groups — it also expresses a 'times as many' comparison between two quantities. Look at 42 = 6 × 7: you can read it as '42 is 6 times as many as 7' (or, because multiplication is commutative, '42 is 7 times as many as 6'). On a tape diagram, draw one bar labeled 7 for the base amount, then line up 6 identical copies of that bar to form 42. Always keep 'times as many' (multiplication) distinct from 'more than' (addition).",
    guided: {
      prompt:
        "How can you read the multiplication equation 42 = 6 × 7 as a times-as-many comparison?",
      choices: [
        "42 is 6 more than 7",
        "6 is 42 times as many as 7",
        "42 is 6 times as many as 7",
      ],
      correct: 2,
      hint: "The product 42 is the larger compared total built from 6 copies of 7.",
    },
    practice: {
      prompt:
        "Which multiplication equation translates the verbal statement '54 is 9 times as many as 6'?",
      choices: [
        "54 = 9 × 6",
        "54 = 9 + 6",
        "9 = 54 × 6",
      ],
      correct: 0,
    },
    sort: {
      prompt:
        "Match each multiplicative comparison sentence to its exact multiplication equation.",
      pairs: [
        ["32 is 4 times as many as 8", "32 = 4 × 8"],
        ["45 is 5 times as many as 9", "45 = 5 × 9"],
        ["28 is 7 times as many as 4", "28 = 7 × 4"],
        ["63 is 9 times as many as 7", "63 = 9 × 7"],
      ],
    },
    check: {
      prompt:
        "A tape diagram shows one bar of 9 for Book A and four connected bars of 9 (total 36) for Book B. Which comparison matches this diagram?",
      choices: [
        "Book B has 4 more pages than Book A, shown by 36 = 4 + 9",
        "Book B has 4 times as many pages as Book A, shown by 36 = 4 × 9",
        "Book A has 4 times as many pages as Book B, shown by 9 = 4 × 36",
      ],
      correct: 1,
    },
    reteach:
      "Snap together one short stick of 7 cubes and place it at the top of your desk. Underneath, snap together 6 matching sticks of 7 cubes end to end to make one long train of 42 cubes. Point to the long train and read the math sentence straight off your cubes: '42 is 6 times as long as 7, which we write as 42 = 6 × 7.'",
    transfer: {
      setting: "Comparing heights of plants in science class",
      prompt:
        "In the school greenhouse, a sunflower stands 48 inches tall while a marigold beside it stands 8 inches tall. Which multiplicative comparison accurately relates their heights?",
      choices: [
        "The sunflower is 6 times as tall as the marigold because 48 = 6 × 8",
        "The sunflower is 40 times as tall as the marigold because 48 - 8 = 40",
        "The marigold is 6 times as tall as the sunflower because 8 × 6 = 48",
      ],
      correct: 0,
    },
    show: {
      prompt:
        "Because multiplication is commutative, the equation 56 = 7 × 8 expresses two true multiplicative comparisons. Which choice states both accurately?",
      choices: [
        "56 is 7 more than 8, and 56 is 8 more than 7",
        "56 is 7 times as many as 8, and 56 is 8 times as many as 7",
        "7 is 8 times as many as 56, and 8 is 7 times as many as 56",
      ],
      correct: 1,
      rubric: {
        what: "interpreting and writing multiplication equations as times-as-many comparisons",
        notYet:
          "Reads multiplication equations as additive 'more than' comparisons or reverses which quantity is the larger product.",
        partly:
          "Matches a spoken times-as-many statement to an equation, yet hesitates to describe an equation both ways using commutativity.",
        yes: "Reads and writes multiplication equations as times-as-many comparisons accurately and links each equation to a bar model or diagram.",
      },
    },
  },

  "ccss.math.4.oa.a.2": {
    materials: "bar-model comparison templates, colored paper strips, and unknown-letter equation cards",
    teach:
      "Comparison story problems come in two distinct families: additive comparisons ('more than' or 'fewer than', solved with addition or subtraction) and multiplicative comparisons ('times as many' or 'times as much', solved with multiplication or division). Draw a bar model before choosing an operation! When you know the smaller bar and the multiplier, multiply to find the larger bar; when you know the larger bar and the multiplier — such as a $48 backpack costing 6 times as much as a pencil pouch — divide (48 ÷ 6 = 8) to find the smaller bar.",
    guided: {
      prompt:
        "Jordan gathered 7 sea-glass pebbles on the shore. His older sister gathered 4 times as many pebbles as Jordan. Which equation and solution find his sister's pebble count p?",
      choices: [
        "4 × 7 = p, so p = 28 pebbles",
        "4 + 7 = p, so p = 11 pebbles",
        "7 - 4 = p, so p = 3 pebbles",
      ],
      correct: 0,
      hint: "The phrase '4 times as many' signals 4 equal copies of Jordan's 7 pebbles.",
    },
    practice: {
      prompt:
        "A red backpack costs $48, which is 6 times as much as a pencil pouch. Let c stand for the cost of the pencil pouch. How much does the pencil pouch cost?",
      choices: [
        "$42, because 48 - 6 = 42",
        "$8, because 6 × c = 48 and 48 ÷ 6 = 8",
        "$288, because 48 × 6 = 288",
      ],
      correct: 1,
    },
    sort: {
      prompt:
        "Sort each comparison story statement into multiplicative comparison or additive comparison.",
      pairs: [
        ["Maya ran 3 times as many laps as Eli", "Multiplicative comparison"],
        ["Maya ran 3 more laps than Eli", "Additive comparison"],
        ["A bridge is 5 times as long as a pier", "Multiplicative comparison"],
        ["A bridge is 5 meters longer than a pier", "Additive comparison"],
      ],
    },
    check: {
      prompt:
        "A classroom bookshelf holds 36 graphic novels and 9 poetry books. How many times as many graphic novels as poetry books sit on that shelf?",
      choices: [
        "27 times as many, because 36 - 9 = 27",
        "45 times as many, because 36 + 9 = 45",
        "4 times as many, because 9 × n = 36",
      ],
      correct: 2,
    },
    reteach:
      "Read every comparison story and ask: 'Which item is the bigger amount, and are we adding an extra piece or repeating equal copies?' Draw one small box labeled c for the pencil pouch and 6 connected boxes of size c totaling $48 for the backpack. Looking at the diagram stops you from blindly multiplying 48 × 6 when the backpack is already the larger amount — instead, splitting 48 across 6 equal boxes immediately reveals c = $8.",
    transfer: {
      setting: "Comparing water containers on a field trip",
      prompt:
        "A team cooler holds 24 liters of water, a personal bottle holds 3 liters, and a spare jug holds 3 more liters than the personal bottle. Which statement accurately describes both larger containers?",
      choices: [
        "The cooler holds 21 times as much as the bottle, and the spare jug holds 9 liters",
        "The cooler holds 8 times as much as the bottle, and the spare jug holds 6 liters",
        "The cooler holds 8 liters, and the spare jug holds 27 liters",
      ],
      correct: 1,
    },
    show: {
      prompt:
        "A giant tortoise weighs 72 pounds, which is 8 times as heavy as a small terrier. How many pounds does the terrier weigh?",
      choices: [
        "64 pounds",
        "80 pounds",
        "9 pounds",
      ],
      correct: 2,
      rubric: {
        what: "solving multiplicative comparison stories with multiplication or division and distinguishing them from additive comparisons",
        notYet:
          "Adds or subtracts in times-as-many problems, or always multiplies even when the larger quantity is already given.",
        partly:
          "Solves multiplication-forward times-as-many stories accurately, yet needs a bar model to choose division when solving for the smaller amount or multiplier.",
        yes: "Distinguishes multiplicative from additive comparisons reliably and uses bar models and equations with unknowns to solve both multiplication and division comparison stories.",
      },
    },
  },

  "ccss.math.4.oa.b.4": {
    materials: "square array tiles, 100-charts, and factor-pair T-chart boards",
    teach:
      "Factors are whole numbers that multiply together to form a product, while multiples are the skip-count products of a number. To find every factor pair of a number like 24 without missing any, test whole numbers in order starting from 1: 1 × 24, 2 × 12, 3 × 8, 4 × 6 — stop once your next test number (6) repeats a factor you already found. A whole number greater than 1 with exactly two factors (1 and itself) is prime (such as 2, 19, 29, and 37), while a number with more than two factors is composite (such as 21, 33, and 51); the number 1 is neither prime nor composite.",
    guided: {
      prompt:
        "Which list contains ALL factor pairs of the whole number 24?",
      choices: [
        "(1, 24), (2, 12), and (4, 6)",
        "(1, 24), (2, 12), (3, 8), and (4, 6)",
        "(2, 12), (3, 8), and (4, 6)",
      ],
      correct: 1,
      hint: "Test 1, 2, 3, and 4 in order so you include both (1, 24) and (3, 8).",
    },
    practice: {
      prompt:
        "Test the factors of each number below. Which whole number is PRIME?",
      choices: [
        "27",
        "51",
        "29",
      ],
      correct: 2,
    },
    sort: {
      prompt:
        "Classify each whole number as either a prime number or a composite number using its factor list.",
      pairs: [
        ["19 (factors: 1 and 19)", "Prime number"],
        ["33 (factors: 1, 3, 11, 33)", "Composite number"],
        ["37 (factors: 1 and 37)", "Prime number"],
        ["49 (factors: 1, 7, 49)", "Composite number"],
      ],
    },
    check: {
      prompt:
        "Is 78 a multiple of 6? Choose the accurate answer and reason.",
      choices: [
        "Yes, because 6 × 13 = 78 with zero remainder",
        "No, because multiples of 6 can only end in the digit 6",
        "No, because 6 only divides whole numbers below 60",
      ],
      correct: 0,
    },
    reteach:
      "Build every possible rectangular array out of square tiles to test whether a number is prime or composite. With 19 tiles, you can build only a single long skinny 1 × 19 strip — no 2-row, 3-row, or 4-row rectangle comes out even, proving 19 is prime! With 21 tiles, you can build both a 1 × 21 strip and a neat 3 × 7 rectangle, proving 21 is composite. Always test divisibility by 2, 3, 5, and 7 on odd numbers like 51 (5 + 1 = 6, so 3 × 17 = 51) before declaring a number prime.",
    transfer: {
      setting: "Arranging chairs for a classroom play",
      prompt:
        "Ms. Chen wants to arrange 36 folding chairs into equal rectangular rows with at least 2 rows and at least 2 chairs per row. Which row count will NOT work evenly without leftover chairs?",
      choices: [
        "4 rows",
        "9 rows",
        "5 rows",
      ],
      correct: 2,
    },
    show: {
      prompt:
        "Why is 21 classified as a composite number while 23 is classified as a prime number?",
      choices: [
        "21 has four factors (1, 3, 7, 21), whereas 23 has only two factors (1 and 23)",
        "All odd numbers ending in 1 are composite, and all odd numbers ending in 3 are prime",
        "21 is a multiple of 2, whereas 23 is a multiple of 3",
      ],
      correct: 0,
      rubric: {
        what: "finding factor pairs, testing multiples, and distinguishing prime from composite numbers up to 100",
        notYet:
          "Confuses factors with multiples or assumes every odd number is prime without checking divisibility by 3, 5, or 7.",
        partly:
          "Finds most factor pairs for familiar numbers, yet misses (1, n) or overlooks factors like 3 × 17 = 51.",
        yes: "Lists complete factor pairs systematically for numbers up to 100, verifies multiples accurately, and justifies prime versus composite labels.",
      },
    },
  },

  "ccss.math.4.oa.c.5": {
    materials: "input-output pattern tables, 100-charts, and colored pattern-block shapes",
    teach:
      "A pattern rule tells you how to build each new term from the starting number or shape, such as 'Start at 4, add 5' to generate 4, 9, 14, 19, 24. Looking closely at the generated list almost always uncovers hidden features the rule never explicitly mentioned! In 4, 9, 14, 19, 24, the ones digits alternate 4, 9, 4, 9, and the terms alternate even and odd because adding an odd number (5) flips parity every step. On repeating shape patterns, finding the cycle length lets you predict far-off positions using multiples and remainders.",
    guided: {
      prompt:
        "Start at 4 and apply the rule 'Add 5' to generate 4, 9, 14, 19, 24. Which hidden feature continues across this pattern even though the rule never stated it?",
      choices: [
        "The ones digits alternate between 4 and 9, and terms alternate even and odd",
        "Every term in the pattern stays an even number",
        "Every term in the pattern is an exact multiple of 5",
      ],
      correct: 0,
      hint: "Inspect the final digit and the even/odd pattern of each number from 4 onward.",
    },
    practice: {
      prompt:
        "A repeating shape sequence follows the order: triangle, square, pentagon, triangle, square, pentagon. Which shape appears in the 14th position?",
      choices: [
        "Triangle",
        "Pentagon",
        "Square",
      ],
      correct: 2,
    },
    sort: {
      prompt:
        "Match each pattern rule and opening sequence to the hidden feature that stays true as the pattern continues.",
      pairs: [
        ["Start at 2, rule: Add 4 (2, 6, 10, 14)", "All terms stay even"],
        ["Start at 1, rule: Add 3 (1, 4, 7, 10)", "Terms alternate odd and even"],
        ["Start at 5, rule: Add 10 (5, 15, 25, 35)", "Every term ends in 5"],
        ["Start at 3, rule: Multiply by 2 (3, 6, 12, 24)", "Every term after 3 is even"],
      ],
    },
    check: {
      prompt:
        "A number sequence begins at 7 and follows the rule 'Add 6': 7, 13, 19, 25, 31. What is the 7th term, and is it even or odd?",
      choices: [
        "37, and it is odd because adding 6 skips by 2",
        "43, and it is odd because every term in the sequence stays odd",
        "42, and it is even because 6 is an even number",
      ],
      correct: 1,
    },
    reteach:
      "Number the positions (1st, 2nd, 3rd, 4th...) right above every term in a two-row table so you can spot patterns both horizontally and vertically. For a 3-shape cycle (triangle, square, pentagon), notice that every multiple of 3 — positions 3, 6, 9, and 12 — lands on a pentagon! From position 12 (pentagon), count just two more steps: 13 is triangle and 14 is square, without having to draw all fourteen shapes.",
    transfer: {
      setting: "Tracking a savings jar each week",
      prompt:
        "Leo puts $6 into his savings jar on Week 1 and adds $6 every week after that ($6, $12, $18, $24). What hidden feature holds for every weekly total, and how much money is in the jar on Week 8?",
      choices: [
        "Totals alternate odd and even, and Week 8 reaches $42",
        "Every total ends in the digit 6, and Week 8 reaches $54",
        "Every total is an even multiple of 6, and Week 8 reaches $48",
      ],
      correct: 2,
    },
    show: {
      prompt:
        "Consider the number pattern starting at 3 with the rule 'Add 4': 3, 7, 11, 15, 19, 23. Why can the number 40 NEVER appear anywhere in this pattern?",
      choices: [
        "Every term stays odd because adding an even number to an odd number always gives an odd sum, and 40 is even",
        "The number 40 is larger than 23, and the pattern ends after six terms",
        "Adding 4 always produces multiples of 4, and 40 is not a multiple of 4",
      ],
      correct: 0,
      rubric: {
        what: "generating number or shape patterns from a rule and explaining unstated pattern features",
        notYet:
          "Applies the rule inconsistently across terms or repeats only the stated rule without noticing unstated properties.",
        partly:
          "Generates the next few terms accurately, yet struggles to predict later positions or explain why an unstated feature continues.",
        yes: "Generates number and shape patterns accurately from stated rules, predicts distant terms, and explains unstated features such as parity or repeating cycles.",
      },
    },
  },
};
