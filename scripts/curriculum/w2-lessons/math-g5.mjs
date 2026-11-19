/**
 * Wave 2 authored skill lessons — Math Grade 5 (28 skills).
 *
 * Compiled into `math-g5-lessons-fall-2026.ts` by
 * `scripts/curriculum/k12-9-wave2-lesson-packs.mjs`.
 */
export const lessons = {
  // =========================================================================
  // GEOMETRY (3 skills)
  // =========================================================================

  "ccss.math.5.g.a.2": {
    materials:
      "first-quadrant coordinate grids, labeled axis cards, dry-erase markers, and situation tables",
    teach:
      "A first-quadrant coordinate grid turns a real-world table into points you can read at a glance. The horizontal x-axis shows the first quantity in each ordered pair, and the vertical y-axis shows the second quantity. Starting at the origin (0, 0), move right along the horizontal axis first and then straight up along the vertical axis. For example, if a painting log shows 2 hours covering 14 square feet and 4 hours covering 28 square feet, plot (2, 14) and (4, 28); the point (4, 28) tells you that 4 hours of painting cover 28 square feet.",
    guided: {
      prompt:
        "A reading-club graph uses the horizontal axis for days read and the vertical axis for chapters finished. The point (5, 15) is plotted on the grid. What does (5, 15) tell you about the reading log?",
      choices: [
        "After 5 days of reading, 15 chapters were finished",
        "After 15 days of reading, 5 chapters were finished",
        "Each day had 20 chapters assigned in total",
      ],
      correct: 0,
      hint: "Read the first coordinate along the horizontal days axis, then the second coordinate along the vertical chapters axis.",
    },
    practice: {
      prompt:
        "A greenhouse table tracks sunflower height with weeks on the horizontal axis and height in centimeters on the vertical axis: Week 1 is 4 cm, Week 3 is 10 cm, and Week 6 is 19 cm. Starting from (0, 0), how do you plot the Week 6 measurement?",
      choices: [
        "Move 19 units right and 6 units up",
        "Move 6 units right and 19 units up",
        "Move 6 units up and 13 units right",
      ],
      correct: 1,
    },
    sort: {
      prompt:
        "Match each plotted point from a lemonade-stand graph (horizontal axis = cups sold, vertical axis = dollars earned) to its meaning in context.",
      pairs: [
        ["(4, 6)", "4 cups sold earned 6 dollars"],
        ["(8, 12)", "8 cups sold earned 12 dollars"],
        ["(10, 15)", "10 cups sold earned 15 dollars"],
        ["(0, 0)", "0 cups sold earned 0 dollars"],
      ],
    },
    check: {
      prompt:
        "A bike-trail graph plots hours ridden on the horizontal axis and miles traveled on the vertical axis, showing (1, 9), (2, 18), and (3, 27). At that same steady rate, which ordered pair represents 5 hours of riding?",
      choices: ["(45, 5)", "(5, 36)", "(5, 45)"],
      correct: 2,
    },
    reteach:
      "Picture walking down a long hallway to reach an elevator: first walk sideways along the floor to the right door (the x-coordinate), then ride the elevator straight up to the matching floor (the y-coordinate). Before plotting any point, attach the axis units directly inside the pair—like (3 weeks, 12 dollars)—so the horizontal and vertical values never trade places when you read or explain a graph.",
    transfer: {
      setting: "At the science station",
      prompt:
        "A weather-station graph puts hours since noon on the horizontal axis and millimeters of rain collected on the vertical axis. The plotted point (4, 11) appears on the grid. What does that point report about the storm?",
      choices: [
        "4 hours after noon, 11 millimeters of rain had collected",
        "11 hours after noon, 4 millimeters of rain had collected",
        "Rain fell at 15 millimeters during every single hour",
      ],
      correct: 0,
    },
    show: {
      prompt:
        "A community garden logs seed packets planted on the horizontal axis and tomato seedlings sprouted on the vertical axis. If 7 packets produced 42 seedlings, which ordered pair and explanation match the data?",
      choices: [
        "(42, 7) showing 42 packets produced 7 seedlings",
        "(7, 42) showing 7 packets produced 42 seedlings",
        "(7, 49) showing 7 packets produced 49 seedlings",
      ],
      correct: 1,
      rubric: {
        what: "plotting and interpreting first-quadrant coordinate pairs in real-world contexts",
        notYet:
          "Reverses horizontal and vertical coordinates or names grid numbers without linking them to the axis labels.",
        partly:
          "Plots ordered pairs accurately from a table, yet needs prompting to state what both coordinates mean with units.",
        yes: "Plots Quadrant I points accurately from real-world data and explains what each coordinate represents in context.",
      },
    },
  },

  "ccss.math.5.g.b.3": {
    materials:
      "labeled quadrilateral attribute cards, geoboards with rubber bands, and nested family-ring mats",
    teach:
      "In geometry, flat shapes belong to nested categories, and every defining attribute of a broader category automatically belongs to every subcategory inside it. For instance, every parallelogram has two pairs of parallel sides and opposite sides of equal length. Because every rectangle is a special kind of parallelogram, every rectangle inherits both of those traits while adding four right angles. Because every square sits inside the rectangle family, every square automatically inherits all rectangle and parallelogram traits too.",
    guided: {
      prompt:
        "Every rhombus is a parallelogram, and every parallelogram has opposite angles of equal measure. Based on category attributes alone, what must be true of every rhombus?",
      choices: [
        "Every rhombus must have four right angles",
        "Every rhombus must have opposite angles of equal measure",
        "Every rhombus must have sides of four different lengths",
      ],
      correct: 1,
      hint: "Any shape inside the parallelogram family automatically keeps every rule that holds for all parallelograms.",
    },
    practice: {
      prompt:
        "All rectangles have diagonals of equal length and four right angles. Because every square is a subcategory of rectangles, which claim must hold for every square?",
      choices: [
        "Only large squares have four right angles",
        "Squares keep four equal sides while giving up right angles",
        "Every square has diagonals of equal length and four right angles",
      ],
      correct: 2,
    },
    sort: {
      prompt:
        "Sort each attribute statement by whether the property is always passed down to the subcategory or is not passed upward to the broader group.",
      pairs: [
        [
          "All quadrilaterals have 4 sides → All parallelograms have 4 sides",
          "Always inherited",
        ],
        [
          "All rectangles have 4 right angles → All squares have 4 right angles",
          "Always inherited",
        ],
        [
          "All squares have 4 equal sides → All rectangles have 4 equal sides",
          "Not inherited upward",
        ],
        [
          "All rhombuses have 4 equal sides → All parallelograms have 4 equal sides",
          "Not inherited upward",
        ],
      ],
    },
    check: {
      prompt:
        "A student argues, 'Every rectangle is a quadrilateral, so every quadrilateral must have four right angles.' Why does that reasoning break down?",
      choices: [
        "Attributes pass downward from a broader category to a subcategory, not upward from a subcategory to a broader category",
        "Quadrilaterals have five sides, so rectangles cannot sit inside them",
        "Rectangles lose their right angles whenever they are tilted on a corner",
      ],
      correct: 0,
    },
    reteach:
      "Picture nesting bowls labeled Polygons (largest), Quadrilaterals, Parallelograms, Rectangles, and Squares (smallest). Drop a rule card—such as 'opposite sides are parallel'—into the Parallelograms bowl: every smaller bowl tucked inside it is covered by that rule too. A stricter rule placed inside the small Squares bowl ('four equal sides and four right angles') stays inside that bowl and does not stretch outward to every rectangle.",
    transfer: {
      setting: "In a blueprint check",
      prompt:
        "A tile specification calls for rhombuses so every tile has four congruent sides. A supplier ships square tiles. Do square tiles satisfy the rhombus specification?",
      choices: [
        "No, because squares have right angles and rhombuses never can",
        "Yes, because every square is a rhombus with four congruent sides",
        "No, because rhombuses are outside the quadrilateral family",
      ],
      correct: 1,
    },
    show: {
      prompt:
        "All polygons are closed flat figures made of straight segments, and all parallelograms are polygons with two pairs of parallel sides. Which conclusion follows strictly from category inheritance?",
      choices: [
        "Every polygon must have two pairs of parallel sides",
        "Every closed flat figure with straight segments is a rectangle",
        "Every square is a closed flat figure with straight segments and two pairs of parallel sides",
      ],
      correct: 2,
      rubric: {
        what: "explaining how defining attributes pass from broader 2D categories to subcategories",
        notYet:
          "Treats squares, rectangles, and rhombuses as separate groups with no shared inherited properties.",
        partly:
          "Identifies one inherited trait for squares, yet reverses direction by assuming broader families inherit square-only traits.",
        yes: "Explains that every property of a broader 2D category belongs to every subcategory and tests claims accurately.",
      },
    },
  },

  "ccss.math.5.g.b.4": {
    materials:
      "2D polygon cutout deck, branching hierarchy charts, and dry-erase Venn rings",
    teach:
      "A two-dimensional shape hierarchy organizes flat figures from the broadest family at the top down to the most specific family at the bottom. Starting with Polygons, move to Quadrilaterals (4 sides), then Parallelograms (2 pairs of parallel sides), which branch into Rectangles (4 right angles) and Rhombuses (4 equal sides) before meeting at Squares (both 4 right angles and 4 equal sides). A figure belongs to every category along its path up the tree—so a square is simultaneously a square, rectangle, rhombus, parallelogram, quadrilateral, and polygon.",
    guided: {
      prompt:
        "On a quadrilateral hierarchy tree ordered from broadest at the top to most specific at the bottom, which category sits directly above Rectangle?",
      choices: ["Square", "Triangle", "Parallelogram"],
      correct: 2,
      hint: "Look for the broader four-sided family defined by two pairs of parallel sides before adding four right angles.",
    },
    practice: {
      prompt:
        "A flat figure has four 5-inch straight sides, two pairs of parallel sides, and angles measuring 60°, 120°, 60°, and 120°. Which list names every hierarchy category this figure belongs to?",
      choices: [
        "Polygon, quadrilateral, parallelogram, and rhombus",
        "Polygon, quadrilateral, parallelogram, and rectangle",
        "Polygon, quadrilateral, rectangle, and square",
      ],
      correct: 0,
    },
    sort: {
      prompt:
        "Match each described four-sided figure to its most specific category in the quadrilateral hierarchy.",
      pairs: [
        ["4 equal sides and 4 right angles", "Square"],
        [
          "2 pairs of parallel sides, 4 right angles, sides 4 cm and 9 cm",
          "Rectangle",
        ],
        [
          "4 equal sides of 7 cm with opposite angles 70° and 110°",
          "Rhombus",
        ],
        [
          "Opposite sides 6 cm and 10 cm, parallel, with no right angles",
          "Parallelogram",
        ],
      ],
    },
    check: {
      prompt:
        "In a triangle hierarchy sorted by angles and side lengths, a triangle has side lengths 8 cm, 8 cm, and 5 cm, and angles 72°, 72°, and 36°. How is it classified?",
      choices: [
        "Obtuse equilateral triangle",
        "Acute isosceles triangle",
        "Right scalene triangle",
      ],
      correct: 1,
    },
    reteach:
      "Use a property ladder from bottom to top to tag any quadrilateral with all of its true names. Check each rung in order: Closed with straight sides? (Polygon.) Four sides? (Quadrilateral.) Two pairs of parallel sides? (Parallelogram.) Four right angles? (Rectangle.) Four equal sides? (Rhombus.) Both four right angles and four equal sides? (Square.) Every rung you check stays on the figure's family tree.",
    transfer: {
      setting: "In a mosaic studio",
      prompt:
        "An artist sorts glass tiles into nested trays: an outer parallelogram tray holds two overlapping inner trays labeled Rectangles and Rhombuses. Where does a tile with four 3-inch sides and four 90° corners belong?",
      choices: [
        "Inside the parallelogram tray, outside both inner trays",
        "Inside the rectangle tray only, outside the rhombus tray",
        "In the overlap where the rectangle and rhombus trays meet",
      ],
      correct: 2,
    },
    show: {
      prompt:
        "Which hierarchy path moves strictly from broadest category to most specific subcategory?",
      choices: [
        "Polygons → Quadrilaterals → Parallelograms → Rectangles → Squares",
        "Quadrilaterals → Polygons → Squares → Parallelograms → Rectangles",
        "Polygons → Rectangles → Quadrilaterals → Squares → Parallelograms",
      ],
      correct: 0,
      rubric: {
        what: "classifying 2D figures into a property-based hierarchy at every applicable level",
        notYet:
          "Places specific categories like squares above broader groups or assigns only one label when several hierarchy levels fit.",
        partly:
          "Orders the main quadrilateral chain accurately, yet overlooks that squares sit inside both rectangles and rhombuses.",
        yes: "Builds an accurate 2D hierarchy from broadest to most specific and classifies figures at every level they satisfy.",
      },
    },
  },

  // =========================================================================
  // MEASUREMENT AND DATA (6 skills)
  // =========================================================================

  "ccss.math.5.md.a.1": {
    materials:
      "metric and customary conversion tables, meter sticks, and decimal place-value strips",
    teach:
      "To convert measurements within the same system, compare the sizes of the two units first. Changing from a larger unit to a smaller unit produces MORE smaller units, so multiply; changing from a smaller unit to a larger unit produces FEWER larger units, so divide. For example, because 1 meter = 100 centimeters, 5 cm = 5 ÷ 100 = 0.05 m, while 2.4 m = 2.4 × 100 = 240 cm. In multi-step problems, convert all quantities to the same unit before adding, subtracting, or sharing, and report the final answer in the asked-for unit.",
    guided: {
      prompt:
        "A science-kit ribbon measures 35 centimeters long. Since 1 meter equals 100 centimeters, what is the ribbon's length in meters?",
      choices: ["0.35 meters", "3.5 meters", "3,500 meters"],
      correct: 0,
      hint: "Meters are larger than centimeters, so divide 35 by 100.",
    },
    practice: {
      prompt:
        "A hiker carries a 2-liter canteen and a 650-milliliter bottle of water. After drinking 900 milliliters on the trail, how many milliliters of water remain? (1 liter = 1,000 milliliters)",
      choices: ["1,150 milliliters", "2,250 milliliters", "1,750 milliliters"],
      correct: 2,
    },
    sort: {
      prompt:
        "Match each measurement to its exact equivalent in the requested unit.",
      pairs: [
        ["450 grams (in kilograms)", "0.45 kilograms"],
        ["3.2 kilometers (in meters)", "3,200 meters"],
        ["48 inches (in feet)", "4 feet"],
        ["3 pounds (in ounces)", "48 ounces"],
      ],
    },
    check: {
      prompt:
        "A wooden board is 6 feet long. Priya saws off two pieces that are each 20 inches long. How many inches of board remain? (1 foot = 12 inches)",
      choices: ["52 inches", "32 inches", "26 inches"],
      correct: 1,
    },
    reteach:
      "Write two quick rules at the top of your scratch sheet: 'Larger unit → Smaller unit: Multiply' and 'Smaller unit → Larger unit: Divide.' For metric units, every step up or down multiplies or divides by a power of 10 (1,000 mm = 100 cm = 1 m; 1,000 g = 1 kg; 1,000 mL = 1 L). Convert every measurement into the unit named in the final question first, then perform the arithmetic and double-check that your result makes size sense.",
    transfer: {
      setting: "In the chemistry lab",
      prompt:
        "A student pours 0.75 liters of saline solution into a beaker, adds 450 milliliters more, and divides the full mixture equally into 4 flasks. How many milliliters go into each flask?",
      choices: ["150 milliliters", "250 milliliters", "300 milliliters"],
      correct: 2,
    },
    show: {
      prompt:
        "A shipping crate holds at most 5 kilograms of books. Four textbooks each have a mass of 850 grams. How many kilograms of capacity remain under the 5-kilogram limit? (1 kg = 1,000 g)",
      choices: ["1.6 kilograms", "2.6 kilograms", "3.4 kilograms"],
      correct: 0,
      rubric: {
        what: "converting units in both directions within a system and solving multi-step problems",
        notYet:
          "Combines measurements with mixed units directly without converting them to a shared unit first.",
        partly:
          "Completes a single unit conversion accurately, yet misplaces a decimal or leaves out the final step in a multi-step problem.",
        yes: "Converts units accurately in both directions, including decimals, and solves multi-step problems in the requested unit.",
      },
    },
  },

  "ccss.math.5.md.b.2": {
    materials:
      "fraction rulers marked to eighths, pre-labeled line-plot boards, sticky dots, and fraction strips",
    teach:
      "On a fractional line plot, each X above a tick mark stands for one recorded measurement at that exact fraction. To add, subtract, or equally redistribute measurements plotted in halves, fourths, and eighths, rewrite all fractions with a common denominator—usually eighths, since 1/2 = 4/8 and 1/4 = 2/8. For example, if 4 beakers hold two X's at 1/4 cup and two X's at 3/4 cup, the total liquid is 1/4 + 1/4 + 3/4 + 3/4 = 8/4 = 2 cups; pouring it evenly across all 4 beakers puts 2 ÷ 4 = 1/2 cup in each.",
    guided: {
      prompt:
        "A line plot shows the weights of 5 trail-mix bags: two X's at 1/4 pound, two X's at 1/2 pound, and one X at 1 pound. What is the combined weight of all 5 bags?",
      choices: ["1 3/4 pounds", "2 1/2 pounds", "3 1/4 pounds"],
      correct: 1,
      hint: "Multiply each fraction label by the number of X's stacked above it, then add all three subtotals.",
    },
    practice: {
      prompt:
        "A class plots 6 earthworm lengths on a line plot: one X at 3/8 inch, three X's at 5/8 inch, and two X's at 7/8 inch. What is the difference between the longest and shortest recorded lengths?",
      choices: ["1/2 inch", "3/8 inch", "5/8 inch"],
      correct: 0,
    },
    sort: {
      prompt:
        "Match each line-plot analysis question to the fraction operation that answers it.",
      pairs: [
        [
          "Find the total amount across every X on the plot",
          "Add every plotted measurement",
        ],
        [
          "Find the spread from the greatest X to the least X",
          "Subtract least from greatest",
        ],
        [
          "Redistribute the full amount evenly into all containers",
          "Divide total by the count of X's",
        ],
        [
          "Find the subtotal of 4 identical X's stacked at 3/8",
          "Multiply 4 by 3/8",
        ],
      ],
    },
    check: {
      prompt:
        "A line plot records water in 4 rain gauges: one X at 1/8 inch, one X at 3/8 inch, one X at 5/8 inch, and one X at 7/8 inch. If all the water is combined and divided equally among the 4 gauges, how much water goes into each gauge?",
      choices: ["1/4 inch", "3/4 inch", "1/2 inch"],
      correct: 2,
    },
    reteach:
      "Translate every tick mark on the line plot into eighths before computing: 1/4 = 2/8, 1/2 = 4/8, and 3/4 = 6/8. Write each value once for every X stacked above it—three X's at 2/8 means 2/8 + 2/8 + 2/8 = 6/8. Sum all numerators to get the grand total, and whenever a story asks for equal redistribution, divide that total by the total number of X's.",
    transfer: {
      setting: "In the school woodshop",
      prompt:
        "A line plot shows 6 wooden dowel offcuts: two X's at 1/4 foot, three X's at 1/2 foot, and one X at 3/4 foot. Placed end to end, what is the combined length of all 6 offcuts?",
      choices: ["2 3/4 feet", "2 1/4 feet", "1 3/4 feet"],
      correct: 0,
    },
    show: {
      prompt:
        "A line plot shows honey in 6 jars: two X's at 1/4 cup, two X's at 1/2 cup, and two X's at 3/4 cup. If all the honey is redistributed equally across the 6 jars, how much honey will each jar hold?",
      choices: ["1/4 cup", "1/2 cup", "3/4 cup"],
      correct: 1,
      rubric: {
        what: "interpreting line plots in halves, fourths, and eighths and applying fraction operations to the data",
        notYet:
          "Adds only the distinct tick labels on the axis while overlooking how many X's sit above each label.",
        partly:
          "Finds totals or differences in eighths accurately, yet omits dividing by the total count of X's when redistributing equally.",
        yes: "Accounts for every plotted X using common denominators and solves total, difference, and equal-redistribution questions accurately.",
      },
    },
  },

  "ccss.math.5.md.c.3": {
    materials:
      "centimeter unit cubes, clear plastic rectangular boxes, and area-versus-volume comparison mats",
    teach:
      "Volume is the amount of three-dimensional space INSIDE a solid figure, distinct from the flat area covering its outside surface. To measure volume, we use a unit cube—a cube whose edges each measure 1 unit long—which holds exactly 1 cubic unit of volume. When a solid container is packed completely with identical unit cubes leaving zero gaps and zero overlaps, the count of cubes equals its volume: 18 packed unit cubes means a volume of 18 cubic units.",
    guided: {
      prompt:
        "Maya fills a hollow gift box completely with 1-inch unit cubes so there are no empty gaps and no cubes extending above the rim. Which attribute of the box is Maya measuring?",
      choices: [
        "The perimeter around the lid",
        "The flat area of one outside face",
        "The volume of space inside the box",
      ],
      correct: 2,
      hint: "Consider whether packing solid cubes fills 3D interior space or covers a flat outside edge.",
    },
    practice: {
      prompt:
        "Devon places 24 centimeter cubes inside a plastic container, leaving an empty gap along one corner wall. Why is 24 cubic centimeters not the true volume of the container?",
      choices: [
        "Centimeter cubes are too small to measure rectangular containers",
        "Volume packing must fill the solid completely with no gaps or overlaps",
        "Volume must always be reported in square centimeters instead",
      ],
      correct: 1,
    },
    sort: {
      prompt:
        "Match each classroom measurement task to whether it measures length, area, or volume.",
      pairs: [
        [
          "Finding how much sand fills a rectangular terrarium",
          "Volume (cubic units)",
        ],
        [
          "Packing a storage crate tightly with 1-foot cubes",
          "Volume (cubic units)",
        ],
        [
          "Covering a tabletop with flat 1-inch square tiles",
          "Area (square units)",
        ],
        [
          "Measuring ribbon to wrap once around a picture frame",
          "Length (linear units)",
        ],
      ],
    },
    check: {
      prompt:
        "A solid prism is packed tightly from 30 identical cubes, each with 1-inch edges and zero gaps or overlaps. Which statement reports its volume accurately?",
      choices: [
        "Its volume is 30 cubic inches",
        "Its volume is 30 square inches",
        "Its volume is 30 inches",
      ],
      correct: 0,
    },
    reteach:
      "Set three measuring tools side by side: a 1-inch strip (1 dimension for length), a 1-inch flat square tile (2 dimensions for area), and a 1-inch solid cube (3 dimensions for volume). Flat paper squares cannot fill a fish tank because space inside a solid has height as well as length and width. Only identical unit cubes packed tightly with no gaps or overlaps measure the full 3D space inside.",
    transfer: {
      setting: "At the shipping counter",
      prompt:
        "A puzzle maker packs 1-centimeter foam cubes tightly inside a rectangular puzzle box until the lid closes flush with zero gaps. Exactly 45 cubes fit inside. What is the box's volume?",
      choices: [
        "45 square centimeters",
        "45 cubic centimeters",
        "45 linear centimeters",
      ],
      correct: 1,
    },
    show: {
      prompt:
        "Which statement accurately describes a unit cube and how it measures a solid figure's volume?",
      choices: [
        "A flat square with 1-unit sides taped across the outside faces of a box",
        "Cubes of mixed sizes stacked loosely inside a container",
        "A cube with 1-unit edges whose tight, gap-free count equals the solid's volume in cubic units",
      ],
      correct: 2,
      rubric: {
        what: "explaining volume as 3D interior space measured by gap-free packing of unit cubes",
        notYet:
          "Confuses volume with flat surface area or treats loose packing with gaps as a complete volume measure.",
        partly:
          "Identifies volume as interior space measured with cubes, yet omits cubic units or overlooks the no-gaps rule.",
        yes: "Explains volume as 3D interior space measured by packing 1-unit cubes with no gaps or overlaps and names cubic units.",
      },
    },
  },

  "ccss.math.5.md.c.4": {
    materials:
      "interlocking unit cubes, isometric dot paper, and layer-recording charts",
    teach:
      "Counting unit cubes one by one on the outside of a larger prism can miss hidden cubes inside the middle. Instead, organize your count by layers: find how many unit cubes fill ONE complete bottom layer, then multiply or skip-count by the number of identical layers stacked up. For example, a prism made of 1-centimeter cubes with a base of 4 rows of 3 cubes holds 12 cubes per layer. Stacked 3 layers tall, it holds 12 + 12 + 12 = 36 cubes, so its volume is 36 cubic centimeters.",
    guided: {
      prompt:
        "A rectangular prism built from 1-inch cubes has a bottom layer of 5 rows of 2 cubes and stands 4 layers tall. What is the volume of the prism?",
      choices: ["40 cubic inches", "20 cubic inches", "11 cubic inches"],
      correct: 0,
      hint: "Count the cubes in one bottom layer first (5 rows of 2), then combine 4 identical layers.",
    },
    practice: {
      prompt:
        "A warehouse pallet holds identical 1-foot storage cubes arranged in 3 rows of 4 cubes on the bottom, stacked 2 layers high. What is the volume of the stack?",
      choices: ["18 cubic feet", "24 cubic feet", "9 cubic feet"],
      correct: 1,
    },
    sort: {
      prompt:
        "Match each layer-by-layer description of a cube-built prism to its total volume.",
      pairs: [
        ["Bottom layer of 6 centimeter cubes, 3 layers tall", "18 cubic centimeters"],
        ["Bottom layer of 8 inch cubes, 4 layers tall", "32 cubic inches"],
        ["Bottom layer of 9 foot cubes, 2 layers tall", "18 cubic feet"],
        ["Bottom layer of 5 centimeter cubes, 5 layers tall", "25 cubic centimeters"],
      ],
    },
    check: {
      prompt:
        "Noah builds a solid prism of 1-centimeter cubes with 4 cubes across, 4 cubes deep, and 3 layers tall. Looking only at the front, top, and right faces shows 30 visible cubes while 18 cubes stay hidden underneath. What is the prism's full volume?",
      choices: [
        "30 cubic centimeters",
        "16 cubic centimeters",
        "48 cubic centimeters",
      ],
      correct: 2,
    },
    reteach:
      "Slice a cube prism mentally like a loaf of bread so every hidden interior cube gets counted automatically. You can slice horizontally into flat floors (cubes in one base layer × number of floors) OR vertically into upright walls (cubes in one front wall × number of walls deep). Always finish by naming the exact cubic unit—cubic centimeters, cubic inches, cubic feet, or the improvised cube unit.",
    transfer: {
      setting: "In the supply closet",
      prompt:
        "A teacher fills a clear bin with identical tissue-box units (improvised unit cubes). The bottom layer fits 3 boxes across by 3 boxes deep, and 5 identical layers fill the bin to the rim. What is the bin's volume in tissue-box units?",
      choices: [
        "45 cubic tissue-box units",
        "15 cubic tissue-box units",
        "27 cubic tissue-box units",
      ],
      correct: 0,
    },
    show: {
      prompt:
        "A solid rectangular prism made of 1-centimeter cubes measures 6 cubes along the front, 2 cubes going back, and 5 layers tall. What is its volume?",
      choices: [
        "30 cubic centimeters",
        "60 cubic centimeters",
        "13 cubic centimeters",
      ],
      correct: 1,
      rubric: {
        what: "finding prism volume through organized unit-cube layer counting with accurate cubic units",
        notYet:
          "Counts only visible exterior cubes or adds the three edge dimensions instead of counting complete layers.",
        partly:
          "Counts one layer accurately, yet slips when combining all layers or omits the cubic unit label.",
        yes: "Uses organized layer counting that includes hidden cubes and reports volume with the matching cubic unit.",
      },
    },
  },

  "ccss.math.5.md.c.5b": {
    materials:
      "prism dimension cards, base-area grids, and formula anchor cards (V = l × w × h and V = B × h)",
    teach:
      "Layer counting leads straight to two volume formulas for right rectangular prisms. Multiplying length × width calculates the base area B (the number of unit cubes in one bottom layer), and multiplying by height h stacks every layer: V = l × w × h or V = B × h. For example, an aquarium 10 inches long, 6 inches wide, and 8 inches tall has base area B = 10 × 6 = 60 square inches and volume V = 60 × 8 = 480 cubic inches. If you know the volume (480) and base area (60), divide 480 ÷ 60 = 8 inches to find the unknown height.",
    guided: {
      prompt:
        "A wooden planter box measures 9 feet long, 4 feet wide, and 2 feet high. Using V = l × w × h, what volume of soil fills the planter box?",
      choices: ["36 cubic feet", "72 cubic feet", "15 cubic feet"],
      correct: 1,
      hint: "Multiply 9 × 4 first to find the base area, then multiply by the height of 2 feet.",
    },
    practice: {
      prompt:
        "A rectangular storage chest has a base area of 42 square inches and a height of 7 inches. Using V = B × h, what is the chest's volume?",
      choices: ["49 cubic inches", "284 cubic inches", "294 cubic inches"],
      correct: 2,
    },
    sort: {
      prompt:
        "Match each right rectangular prism's given measurements to its exact volume or unknown edge length.",
      pairs: [
        ["l = 5 cm, w = 3 cm, h = 6 cm", "V = 90 cubic centimeters"],
        ["Base area B = 24 sq ft, h = 5 ft", "V = 120 cubic feet"],
        ["V = 84 cubic in, l = 7 in, w = 4 in", "h = 3 inches"],
        ["V = 150 cubic cm, Base area B = 30 sq cm", "h = 5 centimeters"],
      ],
    },
    check: {
      prompt:
        "A rectangular aquarium holds 360 cubic inches of water. Its base is 12 inches long and 5 inches wide. How tall is the water in the aquarium?",
      choices: ["6 inches", "12 inches", "30 inches"],
      correct: 0,
    },
    reteach:
      "Think of V = B × h as a multiplication-division family: multiply B × h to find V, or divide V ÷ B to find a missing height h. When you have all three edge lengths l, w, and h, remember that multiplication is associative—group the two friendliest numbers first (such as 5 × 8 = 40, then 40 × 7 = 280) to keep calculations clean.",
    transfer: {
      setting: "At the library packing table",
      prompt:
        "A display book carton needs a volume of 432 cubic inches. Its rectangular base measures 9 inches by 8 inches. What height must the carton have?",
      choices: ["8 inches", "6 inches", "12 inches"],
      correct: 1,
    },
    show: {
      prompt:
        "A baker uses a rectangular loaf pan with a base area of 35 square centimeters and a depth of 9 centimeters. What is the volume of the loaf pan?",
      choices: [
        "44 cubic centimeters",
        "285 cubic centimeters",
        "315 cubic centimeters",
      ],
      correct: 2,
      rubric: {
        what: "applying V = l × w × h and V = B × h to find prism volumes and missing dimensions",
        notYet:
          "Adds the three dimensions together or multiplies only length by width while omitting the height.",
        partly:
          "Calculates volume accurately when all three edges are given, yet needs help dividing to find an unknown edge.",
        yes: "Selects V = l × w × h or V = B × h appropriately to find prism volumes and unknown edges in real-world problems.",
      },
    },
  },

  "ccss.math.5.md.c.5c": {
    materials:
      "two-color interlocking cubes, composite L-prism diagrams, and decomposition recording sheets",
    teach:
      "Volume is additive: when a solid is built from two non-overlapping right rectangular prisms—such as an L-shaped bin or a two-step concrete bench—you can decompose it into two separate prisms, calculate each volume, and add them together. For example, a bench with a bottom prism of 8 ft × 3 ft × 2 ft (48 cubic feet) and a non-overlapping top prism of 8 ft × 1 ft × 2 ft (16 cubic feet) has a combined volume of 48 + 16 = 64 cubic feet. Check shared outer edges carefully so no corner gets counted twice.",
    guided: {
      prompt:
        "An L-shaped wooden pedestal decomposes cleanly into two non-overlapping rectangular prisms: Prism A is 6 in × 4 in × 3 in, and Prism B is 5 in × 4 in × 2 in. What is the pedestal's combined volume?",
      choices: ["72 cubic inches", "96 cubic inches", "112 cubic inches"],
      correct: 2,
      hint: "Compute Prism A (6 × 4 × 3) and Prism B (5 × 4 × 2) separately, then add both volumes.",
    },
    practice: {
      prompt:
        "A stage platform joins two non-overlapping rectangular boxes side by side. The left box is 10 ft long, 5 ft wide, and 3 ft tall; the right box is 4 ft long, 5 ft wide, and 2 ft tall. What is the total volume of the stage?",
      choices: ["190 cubic feet", "210 cubic feet", "140 cubic feet"],
      correct: 0,
    },
    sort: {
      prompt:
        "Match each pair of non-overlapping rectangular prisms to their combined composite volume.",
      pairs: [
        ["(4 × 3 × 2 cm) plus (5 × 2 × 2 cm)", "44 cubic centimeters"],
        ["(6 × 2 × 3 in) plus (4 × 2 × 2 in)", "52 cubic inches"],
        ["(5 × 4 × 2 ft) plus (3 × 4 × 3 ft)", "76 cubic feet"],
        ["(7 × 3 × 2 cm) plus (3 × 3 × 2 cm)", "60 cubic centimeters"],
      ],
    },
    check: {
      prompt:
        "A trophy stand consists of a base box measuring 12 cm long, 6 cm wide, and 4 cm tall, topped by a centered tower measuring 4 cm long, 6 cm wide, and 9 cm tall. What is the total volume of the stand?",
      choices: [
        "432 cubic centimeters",
        "504 cubic centimeters",
        "648 cubic centimeters",
      ],
      correct: 1,
    },
    reteach:
      "Shade the two non-overlapping prisms in two different colors—say blue and yellow—so no region gets counted twice. Whenever one label spans the entire outside length (like 11 m across both sections when the blue prism takes 7 m), subtract 11 - 7 = 4 m to find the yellow prism's own length before multiplying l × w × h for each color and adding the two volumes.",
    transfer: {
      setting: "Designing a garden bed",
      prompt:
        "An L-shaped raised planter is 2 feet deep everywhere and 3 feet wide along both wings. The main wing is 10 feet long, and the side wing extends 6 feet beyond it without overlapping. How many cubic feet of soil fill the entire planter?",
      choices: ["78 cubic feet", "114 cubic feet", "96 cubic feet"],
      correct: 2,
    },
    show: {
      prompt:
        "A concrete step block is 8 cm wide everywhere and 10 cm long across the bottom: the front 5 cm section stands 3 cm tall, and the back 5 cm section stands 7 cm tall. What is the total volume of the concrete block?",
      choices: [
        "400 cubic centimeters",
        "560 cubic centimeters",
        "320 cubic centimeters",
      ],
      correct: 0,
      rubric: {
        what: "decomposing composite solids into two non-overlapping rectangular prisms and summing their volumes",
        notYet:
          "Multiplies the outer length, width, and height as one solid box or double-counts the shared corner.",
        partly:
          "Splits the solid into two non-overlapping prisms, yet misreads a shared edge length for one section.",
        yes: "Decomposes composite solids cleanly with no overlap, calculates each prism's volume accurately, and sums them with cubic units.",
      },
    },
  },

  // =========================================================================
  // NUMBER AND OPERATIONS IN BASE TEN (7 skills)
  // =========================================================================

  "ccss.math.5.nbt.a.1": {
    materials:
      "decimal place-value charts (thousands to thousandths), base-ten flat/rod/cube models, and digit-shift sliders",
    teach:
      "In our base-ten system, the ten-to-one pattern works in both directions across whole numbers and decimals alike. Moving a digit one place to the left makes its value 10 times as much; moving the same digit one place to the right makes its value 1/10 as much. In 44.4, the 4 in the tens place (40) is 10 times the 4 in the ones place (4), while the 4 in the tenths place (0.4) is 1/10 of the 4 in the ones place. Just as 1 ten trades for 10 ones, 1 tenth trades for 10 hundredths.",
    guided: {
      prompt:
        "Compare the two 6s in the number 36.62. How does the value of the 6 in the ones place compare to the value of the 6 in the tenths place?",
      choices: [
        "It is 10 times as great",
        "It is 1/10 as great",
        "It is 100 times as great",
      ],
      correct: 0,
      hint: "The ones place sits exactly one column to the left of the tenths place.",
    },
    practice: {
      prompt:
        "In the measurement 5.88 meters, how does the value of the 8 in the hundredths place compare to the value of the 8 in the tenths place?",
      choices: [
        "0.08 is 10 times the value of 0.8",
        "0.08 is equal to 0.8 because both digits are 8",
        "0.08 is 1/10 the value of 0.8",
      ],
      correct: 2,
    },
    sort: {
      prompt:
        "Match each pair of values to the base-ten relationship comparing the FIRST value to the SECOND value.",
      pairs: [
        ["70 compared to 7", "10 times as much"],
        ["0.7 compared to 0.07", "10 times as much"],
        ["0.07 compared to 0.7", "1/10 as much"],
        ["0.007 compared to 0.07", "1/10 as much"],
      ],
    },
    check: {
      prompt:
        "A student models 0.3 on a hundredths grid by shading 3 full columns, where each column equals 0.1. How many tiny hundredths squares (0.01) equal 0.3, and why?",
      choices: [
        "3 hundredths squares, because each column equals 1 hundredth",
        "30 hundredths squares, because each tenth trades for 10 hundredths",
        "300 hundredths squares, because each tenth trades for 100 hundredths",
      ],
      correct: 1,
    },
    reteach:
      "Use a money-trade tray with $10 bills (tens), $1 coins (ones), dimes ($0.10, tenths), and pennies ($0.01, hundredths). Every move one column to the right splits 1 piece into 10 smaller pieces—1 dime breaks into 10 pennies, so 1 penny is 1/10 of a dime. Every move one column to the left bundles 10 pieces into 1 larger piece—10 dimes make $1, so a dollar is 10 times a dime.",
    transfer: {
      setting: "At the lab balance scale",
      prompt:
        "Sample A has a mass of 0.45 grams and Sample B has a mass of 4.5 grams. How does the value of the digit 5 in Sample A compare to the value of the digit 5 in Sample B?",
      choices: [
        "The 5 in Sample A is 10 times the 5 in Sample B",
        "The 5 in Sample A is 100 times the 5 in Sample B",
        "The 5 in Sample A is 1/10 of the 5 in Sample B",
      ],
      correct: 2,
    },
    show: {
      prompt:
        "In which number is the value of the digit 9 equal to 1/10 of the value of the digit 9 in 19.24?",
      choices: ["42.91", "91.42", "42.19"],
      correct: 0,
      rubric: {
        what: "comparing neighboring place values across whole numbers and decimals using 10× and 1/10 relationships",
        notYet:
          "Treats identical digits in different places as equal or reverses 10 times and 1/10 relationships.",
        partly:
          "Explains the 10-times shift for whole numbers accurately, yet hesitates when comparing tenths, hundredths, and thousandths.",
        yes: "Explains both the 10-times (left) and 1/10 (right) shift accurately across whole-number and decimal places.",
      },
    },
  },

  "ccss.math.5.nbt.a.2": {
    materials:
      "powers-of-ten exponent cards, sliding decimal place-value charts, and calculator verification logs",
    teach:
      "A whole-number exponent on 10 counts how many times 10 is multiplied as a factor: 10¹ = 10, 10² (10 to the second power) = 10 × 10 = 100, and 10³ (10 to the third power) = 10 × 10 × 10 = 1,000. Multiplying by 10³ shifts every digit 3 places to the left—so the decimal point appears to move 3 places right: 4.7 × 10³ = 4,700. Dividing by 10² shifts every digit 2 places to the right—so the decimal point appears to move 2 places left: 38.5 ÷ 10² = 0.385.",
    guided: {
      prompt:
        "What is the exact value of 6.25 × 10² (6.25 multiplied by 10 to the second power)?",
      choices: ["62.5", "625", "0.0625"],
      correct: 1,
      hint: "10² equals 100, so shift every digit 2 places to the left (the decimal point moves 2 places right).",
    },
    practice: {
      prompt:
        "Calculate 430 ÷ 10³ by shifting every digit across place-value columns.",
      choices: ["0.43", "4.3", "430,000"],
      correct: 0,
    },
    sort: {
      prompt:
        "Match each power-of-ten expression to its exact product or quotient.",
      pairs: [
        ["8 × 10⁴", "80,000"],
        ["0.92 × 10³", "920"],
        ["54.6 ÷ 10²", "0.546"],
        ["7.1 ÷ 10¹", "0.71"],
      ],
    },
    check: {
      prompt:
        "Why does the product 3.4 × 10³ end with TWO zeros (3,400) rather than THREE zeros?",
      choices: [
        "Because 10³ equals 100 instead of 1,000",
        "Because multiplying a decimal always subtracts 1 from the exponent",
        "Because the first place shift moves the 4 from tenths to ones, and the remaining two shifts place two zeros",
      ],
      correct: 2,
    },
    reteach:
      "Avoid the 'just add zeros' shortcut—it breaks on decimals like 2.5 × 10², which equals 250 rather than 2.500! Instead, keep the decimal point bolted in place on a place-value chart and slide all digits LEFT when multiplying or RIGHT when dividing by the exact count given in the exponent, filling any empty spots before the decimal point with zeros.",
    transfer: {
      setting: "At the print shop",
      prompt:
        "One sheet of heavy poster cardstock is 0.038 centimeters thick. How tall is a neatly stacked pack of 10³ sheets of this cardstock?",
      choices: ["38 centimeters", "3.8 centimeters", "380 centimeters"],
      correct: 0,
    },
    show: {
      prompt:
        "Which equation uses exponents and decimal-shift patterns accurately?",
      choices: [
        "9.5 × 10³ = 950",
        "72.4 ÷ 10² = 0.724",
        "0.16 × 10⁴ = 160",
      ],
      correct: 1,
      rubric: {
        what: "representing powers of 10 with exponents and explaining digit and decimal-point shifts",
        notYet:
          "Appends zeros after a decimal digit (such as 2.500 for 2.5 × 10²) or interprets 10³ as 10 × 3 = 30.",
        partly:
          "Multiplies whole numbers by powers of 10 accurately, yet shifts the opposite way when dividing or working with decimals.",
        yes: "Interprets exponents on 10 accurately and predicts digit and decimal-point shifts for both multiplication and division.",
      },
    },
  },

  "ccss.math.5.nbt.a.3a": {
    materials:
      "thousandths place-value charts, expanded-form strip cards, and word-form reference boards",
    teach:
      "Every decimal through the thousandths place can be expressed three ways: standard numeral, word name, and expanded form. To read a decimal aloud, say the whole number, read the decimal point as 'and,' read the fractional digits as a number, and finish with the place name of the LAST digit. For example, 42.307 is 'forty-two and three hundred seven thousandths,' and its expanded form is (4 × 10) + (2 × 1) + (3 × 1/10) + (7 × 1/1000). The zero in hundredths holds that column open so 7 remains in thousandths.",
    guided: {
      prompt:
        "How is 'nineteen and sixty-four thousandths' written as a standard base-ten numeral?",
      choices: ["19.64", "19.604", "19.064"],
      correct: 2,
      hint: "The last digit 4 must sit in the third place after the decimal point (thousandths), requiring a zero in tenths.",
    },
    practice: {
      prompt: "Which expanded form matches the decimal numeral 8.425?",
      choices: [
        "(8 × 1) + (4 × 1/100) + (2 × 1/10) + (5 × 1/1000)",
        "(8 × 1) + (4 × 1/10) + (2 × 1/100) + (5 × 1/1000)",
        "(8 × 10) + (4 × 1/10) + (2 × 1/100) + (5 × 1/1000)",
      ],
      correct: 1,
    },
    sort: {
      prompt:
        "Match each decimal written in words or expanded form to its standard numeral.",
      pairs: [
        ["Three and five hundredths", "3.05"],
        ["Three and five thousandths", "3.005"],
        ["(3 × 1) + (5 × 1/10) + (2 × 1/1000)", "3.502"],
        ["(3 × 10) + (5 × 1/100)", "30.05"],
      ],
    },
    check: {
      prompt:
        "Which standard decimal numeral equals (6 × 10) + (1 × 1) + (9 × 1/100) + (4 × 1/1000)?",
      choices: ["61.094", "61.94", "60.194"],
      correct: 0,
    },
    reteach:
      "Draw three labeled boxes right after the decimal point: [tenths] [hundredths] [thousandths]. Drop every nonzero digit straight into its named box—for 9 × 1/100 put 9 in [hundredths], and for 4 × 1/1000 put 4 in [thousandths]—then fill every empty box to the left with a 0. That slot chart guarantees every placeholder zero lands in the right column.",
    transfer: {
      setting: "Reading a lab sensor",
      prompt:
        "An automated rain sensor records 'zero and two hundred eight thousandths' inches of rain overnight. Which digital display matches that spoken log?",
      choices: ["0.280 inches", "0.208 inches", "0.028 inches"],
      correct: 1,
    },
    show: {
      prompt:
        "A mineral sample weighs 5.073 grams. Which pair of word name and expanded form both match 5.073?",
      choices: [
        "Five and seventy-three hundredths; (5 × 1) + (7 × 1/10) + (3 × 1/100)",
        "Five and seven hundred three thousandths; (5 × 1) + (7 × 1/10) + (3 × 1/1000)",
        "Five and seventy-three thousandths; (5 × 1) + (7 × 1/100) + (3 × 1/1000)",
      ],
      correct: 2,
      rubric: {
        what: "reading, writing, and expanding decimals through the thousandths place",
        notYet:
          "Omits placeholder zeros in tenths or hundredths or names the decimal by its first fractional digit rather than its last.",
        partly:
          "Matches numerals and spoken names accurately, yet swaps 1/100 and 1/1000 factors in expanded form.",
        yes: "Reads, writes, and expands decimals through thousandths accurately across standard, word, and fraction-expanded forms.",
      },
    },
  },

  "ccss.math.5.nbt.a.3b": {
    materials:
      "aligned decimal place-value mats, thousandths number lines, and comparison symbol tiles",
    teach:
      "To compare two decimals through thousandths, align their decimal points and compare digits place by place from left to right—ones, then tenths, then hundredths, then thousandths. Never compare decimals by counting how many digits they have. For example, to compare 0.4 and 0.399, rewrite 0.4 as 0.400 (400 thousandths) beside 0.399 (399 thousandths): even in the tenths column alone, 4 tenths is greater than 3 tenths, so 0.4 > 0.399. Adding trailing zeros at the far right never changes a decimal's value.",
    guided: {
      prompt:
        "Compare 0.6 and 0.589 by checking each place value from left to right. Which comparison sentence is true?",
      choices: ["0.6 > 0.589", "0.6 < 0.589", "0.6 = 0.589"],
      correct: 0,
      hint: "Look at the tenths place first: 6 tenths (0.600) compared with 5 tenths (0.589).",
    },
    practice: {
      prompt: "Which comparison statement involving thousandths is true?",
      choices: ["4.072 > 4.207", "4.305 < 4.35", "4.8 = 4.08"],
      correct: 1,
    },
    sort: {
      prompt:
        "Match each pair of decimals to the true comparison relationship for the first decimal compared to the second.",
      pairs: [
        ["0.75 compared to 0.750", "Equal (=)"],
        ["2.409 compared to 2.49", "Less than (<)"],
        ["6.12 compared to 6.098", "Greater than (>)"],
        ["0.08 compared to 0.080", "Equal (=)"],
      ],
    },
    check: {
      prompt:
        "Why is 0.4 greater than 0.399 even though 0.399 is written with more digits?",
      choices: [
        "Because fewer digits always make a decimal larger",
        "Because 9 thousandths is smaller than 0 thousandths",
        "Because 0.4 equals 4 tenths (400 thousandths), which is greater than 399 thousandths",
      ],
      correct: 2,
    },
    reteach:
      "Stack both decimals vertically with their decimal points lined up cleanly, and pad the shorter decimal with trailing zeros so both extend to the thousandths column. Now read both decimals as counts of thousandths: 1.500 is 1,500 thousandths and 1.485 is 1,485 thousandths—making 1.5 > 1.485 unmistakable!",
    transfer: {
      setting: "Scoring a gymnastics meet",
      prompt:
        "Four gymnasts earn these balance-beam scores: 9.425, 9.45, 9.398, and 9.409. Which list orders the scores from GREATEST to LEAST?",
      choices: [
        "9.45, 9.425, 9.409, 9.398",
        "9.425, 9.409, 9.398, 9.45",
        "9.398, 9.409, 9.425, 9.45",
      ],
      correct: 0,
    },
    show: {
      prompt:
        "A biologist measures three beetles: Beetle A is 1.24 cm, Beetle B is 1.209 cm, and Beetle C is 1.240 cm. Which statement compares all three accurately?",
      choices: [
        "Beetle B is longer than Beetle A because 209 is greater than 24",
        "Beetle A and Beetle C have equal length, and both are longer than Beetle B",
        "Beetle C is longer than Beetle A because it displays a zero in thousandths",
      ],
      correct: 1,
      rubric: {
        what: "comparing and ordering decimals through thousandths by place-value meaning",
        notYet:
          "Compares fractional digits as whole numbers (judging 0.399 larger than 0.4) without aligning places.",
        partly:
          "Compares decimals with matching lengths accurately, yet hesitates when decimal lengths differ or trailing zeros appear.",
        yes: "Compares decimals place by place from left to right, recognizes equivalent trailing zeros, and explains why shorter decimals can be larger.",
      },
    },
  },

  "ccss.math.5.nbt.a.4": {
    materials:
      "zoomed decimal number lines, midpoint marker strips, and place-value rounding charts",
    teach:
      "Rounding a decimal to any target place means finding which neighboring benchmark in that place is closer. Locate the two candidate values and the exact midpoint halfway between them. For example, to round 7.364 to the nearest tenth, place 7.3 and 7.4 at the ends of a zoomed number line with midpoint 7.35. Since 7.364 sits past 7.35 (its deciding hundredths digit 6 is 5 or greater), 7.364 rounds to 7.4. Rounded to the nearest hundredth between 7.36 and 7.37 (midpoint 7.365), 7.364 rounds to 7.36.",
    guided: {
      prompt:
        "To round 3.482 to the nearest tenth, frame it between candidate tenths 3.4 and 3.5 with midpoint 3.45. What is 3.482 rounded to the nearest tenth?",
      choices: ["3.4", "3.5", "3.48"],
      correct: 1,
      hint: "Compare 3.482 against the midpoint 3.45 to see whether it sits closer to 3.4 or 3.5.",
    },
    practice: {
      prompt: "What is 14.634 rounded to the nearest hundredth?",
      choices: ["14.6", "14.64", "14.63"],
      correct: 2,
    },
    sort: {
      prompt:
        "Match each decimal rounding request to its accurate rounded value.",
      pairs: [
        ["18.275 rounded to the nearest whole number", "18"],
        ["18.275 rounded to the nearest tenth", "18.3"],
        ["18.275 rounded to the nearest hundredth", "18.28"],
        ["18.96 rounded to the nearest tenth", "19.0"],
      ],
    },
    check: {
      prompt:
        "Which decimal rounds to 6.7 when rounded to the nearest tenth?",
      choices: ["6.652", "6.751", "6.649"],
      correct: 0,
    },
    reteach:
      "Underline the target place you are rounding to and circle the single deciding digit immediately to its right. If that deciding digit is 0–4, the underlined digit stays put; if it is 5–9, the underlined digit steps up by 1. When stepping a 9 upward—such as rounding 5.97 to the nearest tenth—read it as 59 tenths stepping up to 60 tenths, which writes neatly as 6.0.",
    transfer: {
      setting: "At the produce scale",
      prompt:
        "A bag of honeycrisp apples weighs 2.984 pounds on a digital scale. The checkout receipt prints weights rounded to the nearest hundredth of a pound. What weight prints on the receipt?",
      choices: ["2.99 pounds", "2.98 pounds", "3.00 pounds"],
      correct: 1,
    },
    show: {
      prompt:
        "A lab cylinder holds 4.962 liters of water. What is this volume rounded to the nearest tenth, and which two candidate tenths frame it on a number line?",
      choices: [
        "4.9 liters, framed by 4.8 and 4.9",
        "4.96 liters, framed by 4.95 and 4.97",
        "5.0 liters, framed by 4.9 and 5.0",
      ],
      correct: 2,
      rubric: {
        what: "rounding decimals to any requested place using candidate benchmarks and place value",
        notYet:
          "Drops digits after the target place without checking proximity, or rounds to a different place than requested.",
        partly:
          "Rounds routine decimals accurately, yet hesitates when rounding a 9 upward across a place-value boundary.",
        yes: "Identifies the two candidate benchmarks and midpoint accurately and rounds decimals cleanly to any named place.",
      },
    },
  },

  "ccss.math.5.nbt.b.5": {
    materials:
      "grid paper for standard-algorithm alignment, area-model mats, and place-value reference strips",
    teach:
      "The standard multiplication algorithm organizes multi-digit multiplication into aligned partial products by place value. To compute 346 × 28, first multiply 346 by 8 ones to get 2,768. Next, place a zero in the ones column before multiplying 346 by 2 because that 2 stands for 20 (2 tens), producing 6,920. Add the two aligned partial products: 2,768 + 6,920 = 9,688. Estimating first (350 × 30 = 10,500) confirms that 9,688 sits in the right ballpark.",
    guided: {
      prompt:
        "In the standard algorithm for 427 × 35, the first partial product is 427 × 5 = 2,135. Why do we write a zero in the ones column before multiplying 427 by the digit 3?",
      choices: [
        "Because every even product must end with zero",
        "Because we add 10 to 427 before starting the second row",
        "Because the digit 3 represents 30 (3 tens), making the second partial product 12,810",
      ],
      correct: 2,
      hint: "Look at the place value of the 3 in 35 before computing the second row.",
    },
    practice: {
      prompt:
        "Use the standard multiplication algorithm at your own pace to calculate the exact product of 264 × 37.",
      choices: ["9,768", "2,640", "9,668"],
      correct: 0,
    },
    sort: {
      prompt:
        "Match each multi-digit multiplication expression to its exact product.",
      pairs: [
        ["125 × 24", "3,000"],
        ["312 × 14", "4,368"],
        ["408 × 23", "9,384"],
        ["215 × 32", "6,880"],
      ],
    },
    check: {
      prompt:
        "Calculate the product of 518 × 46 using the standard algorithm.",
      choices: ["23,728", "23,828", "5,180"],
      correct: 1,
    },
    reteach:
      "Pair the standard algorithm with a 2-row area rectangle so every step makes visible sense. For 264 × 37, split 37 into 30 and 7: the bottom strip (264 × 7 = 1,848) is Row 1, and the top strip (264 × 30 = 7,920) is Row 2. Working on grid paper keeps every column—ones, tens, hundreds, thousands—straight while you regroup.",
    transfer: {
      setting: "Planning concert seating",
      prompt:
        "A school auditorium arranges 28 rows with 136 folding chairs in every row. How many folding chairs are set up in the auditorium?",
      choices: ["1,360 chairs", "3,708 chairs", "3,808 chairs"],
      correct: 2,
    },
    show: {
      prompt:
        "An orchard ships 345 wooden crates of pears, with 26 pears packed inside every crate. How many pears are shipped altogether?",
      choices: ["8,970 pears", "2,760 pears", "8,870 pears"],
      correct: 0,
      rubric: {
        what: "multiplying multi-digit whole numbers accurately with the standard algorithm and explaining partial-product shifts",
        notYet:
          "Omits the placeholder zero in the tens partial product or misaligns columns while summing partial products.",
        partly:
          "Places shifted partial products properly, yet makes a regrouping slip while carrying or adding columns.",
        yes: "Applies the standard multiplication algorithm accurately at own pace and explains the place-value shift of each partial product.",
      },
    },
  },

  "ccss.math.5.nbt.b.6": {
    materials:
      "partial-quotients recording frames, area-model division mats, and compatible-multiple tables",
    teach:
      "You can divide a multi-digit dividend by a two-digit divisor by pulling out friendly multiples of the divisor inside an area model or partial-quotients chart. To divide 864 ÷ 24, picture a rectangle of width 24 and total area 864. Peel off a chunk of 24 × 30 = 720, leaving 864 - 720 = 144. Next peel off 24 × 6 = 144, leaving 0. Adding the partial quotients gives 30 + 6 = 36. Always verify with multiplication: 24 × 36 = 864.",
    guided: {
      prompt:
        "To solve 756 ÷ 18 with an area model, you first remove 18 × 40 = 720 from 756, leaving 36. What is the next partial quotient and final answer?",
      choices: [
        "Next partial quotient is 2, giving a final quotient of 42",
        "Next partial quotient is 3, giving a final quotient of 43",
        "Next partial quotient is 18, giving a final quotient of 58",
      ],
      correct: 0,
      hint: "Find how many 18s fit into the remaining 36, then add that number to 40.",
    },
    practice: {
      prompt:
        "Use partial quotients or an area model to find the exact quotient of 1,472 ÷ 32.",
      choices: ["44", "48", "46"],
      correct: 2,
    },
    sort: {
      prompt:
        "Match each division problem with a two-digit divisor to its exact quotient.",
      pairs: [
        ["672 ÷ 21", "32"],
        ["1,125 ÷ 25", "45"],
        ["1,568 ÷ 28", "56"],
        ["2,376 ÷ 36", "66"],
      ],
    },
    check: {
      prompt:
        "Which area-model equation accurately shows why 1,620 ÷ 45 = 36?",
      choices: [
        "(45 × 30) + (45 × 4) = 1,350 + 180 = 1,530",
        "(45 × 30) + (45 × 6) = 1,350 + 270 = 1,620",
        "(45 × 3) + (45 × 6) = 135 + 270 = 405",
      ],
      correct: 1,
    },
    reteach:
      "Before dividing by a two-digit number like 28, jot a mini multiples menu on the side of your page: ×1 = 28, ×2 = 56, ×5 = 140, ×10 = 280, ×20 = 560. Subtract the largest menu chunk that fits inside your remaining dividend, tally that chunk's factor in the partial-quotient column, and sum all chunks once the remainder is less than the divisor. Multiply quotient × divisor to check!",
    transfer: {
      setting: "Organizing a museum closet",
      prompt:
        "A science museum distributes 1,248 experiment kits equally across 24 storage shelves. How many experiment kits are placed on each shelf?",
      choices: ["48 experiment kits", "54 experiment kits", "52 experiment kits"],
      correct: 2,
    },
    show: {
      prompt:
        "A bakery packs 2,016 blueberry muffins into shipping boxes holding 36 muffins each. How many full boxes of muffins are packed?",
      choices: ["56 boxes", "54 boxes", "62 boxes"],
      correct: 0,
      rubric: {
        what: "dividing up to four-digit dividends by two-digit divisors with equations, arrays, or area models",
        notYet:
          "Subtracts mismatched multiples of the divisor or forgets to combine all partial quotients.",
        partly:
          "Reaches an accurate quotient using partial quotients, yet needs support writing the verifying multiplication or area-model equation.",
        yes: "Divides multi-digit dividends by two-digit divisors accurately and explains every step with equations or area models.",
      },
    },
  },

  // =========================================================================
  // NUMBER AND OPERATIONS — FRACTIONS (9 skills)
  // =========================================================================

  "ccss.math.5.nf.a.2": {
    materials:
      "fraction tiles, common-denominator grid strips, and 0–1/2–1 benchmark number lines",
    teach:
      "When a story adds or subtracts fractions with unlike denominators, first rewrite both fractions with a common denominator so all pieces are the same size. For example, if Aria hikes 2/3 mile before lunch and 1/4 mile after lunch, convert to twelfths: 2/3 = 8/12 and 1/4 = 3/12, giving 8/12 + 3/12 = 11/12 mile. Always test answers with benchmarks like 0, 1/2, and 1: since 2/3 exceeds 1/2 and adding 1/4 lands near 1, 11/12 makes sense—whereas adding tops and bottoms to get 3/7 would fall below 1/2 and be clearly impossible.",
    guided: {
      prompt:
        "A student computes 3/5 + 1/2 = 4/7. Using benchmark fractions like 1/2 and 1, why can you immediately tell that 4/7 is unreasonable?",
      choices: [
        "Because 4/7 is larger than 2 wholes",
        "Because 3/5 is greater than 1/2, so adding 1/2 must exceed 1 whole, whereas 4/7 is less than 1",
        "Because fifths and halves cannot be combined into a sum",
      ],
      correct: 1,
      hint: "Compare 3/5 to the benchmark 1/2 first, then think about adding another 1/2.",
    },
    practice: {
      prompt:
        "Jalen sews 5/6 yard of blue trim and 3/8 yard of silver trim onto a club banner. What is the total length of trim Jalen uses?",
      choices: ["1 5/24 yards", "8/14 yards", "1 1/12 yards"],
      correct: 0,
    },
    sort: {
      prompt:
        "Match each unlike-denominator story calculation to its exact simplified result.",
      pairs: [
        ["1/2 cup milk + 1/3 cup yogurt", "5/6 cup"],
        ["3/4 mile walked - 1/6 mile uphill", "7/12 mile"],
        ["2 1/2 lb flour - 3/4 lb used", "1 3/4 pounds"],
        ["1 2/5 hr practice + 1/2 hr review", "1 9/10 hours"],
      ],
    },
    check: {
      prompt:
        "A pitcher holds 3 1/4 liters of iced tea. After serving 1 5/6 liters to guests, how much iced tea remains in the pitcher?",
      choices: ["2 7/12 liters", "1 7/12 liters", "1 5/12 liters"],
      correct: 2,
    },
    reteach:
      "Start every fraction story with a quick benchmark estimate on a 0–1–2 number line so unreasonable sums get caught right away. Next, draw two equal bars—split one vertically by the first denominator and one horizontally by the second—to find equivalent fractions with a common denominator. In mixed-number subtraction, if the first fraction part is too small, trade 1 whole for equivalent fraction pieces before subtracting.",
    transfer: {
      setting: "On a weekend hike",
      prompt:
        "Elena sets out on a 4-mile trail loop. She hikes 1 3/5 miles before resting and 1 1/2 miles after resting. How far does she still need to walk to complete the 4-mile loop?",
      choices: ["9/10 mile", "1 1/10 miles", "1 3/10 miles"],
      correct: 0,
    },
    show: {
      prompt:
        "A granola mix uses 2 1/3 cups of oats and 1 3/4 cups of chopped nuts. What is the combined dry volume, and does it fit inside a 4-cup mixing bowl?",
      choices: [
        "3 4/7 cups, so it fits comfortably inside the 4-cup bowl",
        "4 1/12 cups, so it is 1/12 cup too much for the 4-cup bowl",
        "3 11/12 cups, so it barely fits inside the 4-cup bowl",
      ],
      correct: 1,
      rubric: {
        what: "solving unlike-denominator fraction and mixed-number word problems with benchmark checks",
        notYet:
          "Adds or subtracts numerators and denominators straight across without rewriting fractions to a common denominator.",
        partly:
          "Finds common denominators accurately, yet makes a regrouping slip on mixed numbers or omits a benchmark check.",
        yes: "Solves unlike-denominator fraction and mixed-number word problems accurately and uses benchmarks to verify reasonableness.",
      },
    },
  },

  "ccss.math.5.nf.b.3": {
    materials:
      "paper food strips for equal sharing, fraction bar tiles, and whole-number benchmark lines",
    teach:
      "A fraction bar is another way to write division: a/b always means a ÷ b. If 3 granola bars are shared equally among 4 campers, slice each bar into 4 fourths so each camper gets one fourth from every bar—a total of 3/4 of a bar (3 ÷ 4 = 3/4). When more whole items are shared than people—such as 7 waffles shared equally among 3 friends—write 7 ÷ 3 = 7/3 = 2 1/3 waffles each, placing the share squarely between 2 and 3 whole waffles.",
    guided: {
      prompt:
        "Five friends share 3 identical pita breads equally. Which division expression and fraction both show one friend's fair share?",
      choices: [
        "5 ÷ 3 = 5/3 of a pita",
        "3 ÷ 5 = 1/5 of a pita",
        "3 ÷ 5 = 3/5 of a pita",
      ],
      correct: 2,
      hint: "Put the number of pitas being shared first as the numerator, and the number of people sharing second as the denominator.",
    },
    practice: {
      prompt:
        "Four art tables divide 15 pounds of modeling clay equally. How many pounds of clay does each table receive, and which two consecutive whole numbers surround that amount?",
      choices: [
        "4/15 pound, between 0 and 1",
        "3 3/4 pounds, between 3 and 4",
        "3 1/4 pounds, between 3 and 4",
      ],
      correct: 1,
    },
    sort: {
      prompt:
        "Match each equal-sharing division situation to the fraction or mixed number each share receives.",
      pairs: [
        ["2 loaves of bread shared among 3 families", "2/3 loaf"],
        ["5 meters of rope cut into 4 equal pieces", "1 1/4 meters"],
        ["11 liters of juice poured evenly into 5 pitchers", "2 1/5 liters"],
        ["4 pies shared equally among 6 tables", "2/3 pie"],
      ],
    },
    check: {
      prompt:
        "A 19-foot cedar plank is sawed into 6 equal shelf boards with zero waste. Between which two whole numbers of feet does the length of one board fall?",
      choices: [
        "Between 3 feet and 4 feet",
        "Between 2 feet and 3 feet",
        "Between 4 feet and 5 feet",
      ],
      correct: 0,
    },
    reteach:
      "Deal out whole items first just like playing cards! To share 5 brownies among 4 people, give everyone 1 whole brownie (using 4 brownies), then slice the 1 leftover brownie into 4 equal fourths so each person gets 1/4 more—giving 1 1/4, which matches 5 ÷ 4 = 5/4 = 1 1/4. Check size every time: if fewer items are shared than people, each share must be less than 1 whole.",
    transfer: {
      setting: "In the school greenhouse",
      prompt:
        "Eight gardening students split 22 kilograms of compost evenly among their garden plots. How many kilograms of compost go into each student's plot?",
      choices: ["2 1/4 kilograms", "2 3/4 kilograms", "3 1/4 kilograms"],
      correct: 1,
    },
    show: {
      prompt:
        "A coach pours 9 gallons of sports drink evenly into 4 water coolers. Which statement accurately expresses each cooler's share?",
      choices: [
        "4 ÷ 9 = 4/9 gallon per cooler",
        "9 ÷ 4 = 2 1/2 gallons per cooler",
        "9 ÷ 4 = 9/4, or 2 1/4 gallons per cooler",
      ],
      correct: 2,
      rubric: {
        what: "interpreting fractions as division (a/b = a ÷ b) and solving equal-sharing problems",
        notYet:
          "Reverses dividend and divisor (writing 5/3 instead of 3/5) or leaves off the fractional remainder.",
        partly:
          "Writes a/b for a ÷ b accurately, yet needs support renaming an improper fraction as a mixed number between two whole numbers.",
        yes: "Interprets a/b as a ÷ b cleanly, solves equal-sharing word problems accurately, and locates quotients between whole numbers.",
      },
    },
  },

  "ccss.math.5.nf.b.4a": {
    materials:
      "two-color counters, tape-diagram strips, and fraction-of-a-set work mats",
    teach:
      "Multiplying a quantity q by a fraction a/b means splitting q into b equal parts and taking a of those parts—which always gives the same result as multiplying a × q and then dividing by b. For example, to find (2/3) × 18, partition 18 into 3 equal groups of 6 and take 2 groups to get 12; alternatively, compute (2 × 18) ÷ 3 = 36 ÷ 3 = 12. Both paths agree! The same reasoning extends to multiplying two fractions: (3/4) × (2/5) takes 3 of 4 equal parts of 2/5, giving (3 × 2)/(4 × 5) = 6/20 = 3/10.",
    guided: {
      prompt:
        "To evaluate (3/5) × 25 with a partition model, split 25 into 5 equal parts and take 3 of those parts. What is the product?",
      choices: ["15", "20", "10"],
      correct: 0,
      hint: "Each of the 5 equal parts of 25 equals 5; now combine 3 of those parts.",
    },
    practice: {
      prompt:
        "Which sequence of operations always produces the exact same value as (4/7) × 21?",
      choices: [
        "Multiply 7 × 21, then divide by 4",
        "Multiply 4 × 21, then divide by 7",
        "Divide 21 by 4, then multiply by 7",
      ],
      correct: 1,
    },
    sort: {
      prompt:
        "Match each fraction-of-a-quantity expression to its exact value.",
      pairs: [
        ["(2/3) × 24", "16"],
        ["(3/4) × 28", "21"],
        ["(5/6) × 18", "15"],
        ["(2/5) × (3/4)", "3/10"],
      ],
    },
    check: {
      prompt:
        "A tape diagram shows a 15-meter length partitioned into 4 equal sections with 3 of the sections shaded. What exact length is shaded?",
      choices: ["10 3/4 meters", "12 meters", "11 1/4 meters"],
      correct: 2,
    },
    reteach:
      "Sketch a bar representing the full quantity—say 30 across the top—and slice it into as many equal boxes as the denominator shows. For (5/6) × 30, slice the bar into 6 boxes of 5 each, then shade 5 boxes to count 5 × 5 = 25. Double-check with the second route: (5 × 30) ÷ 6 = 150 ÷ 6 = 25. Whenever q does not divide evenly by b, writing (a × q)/b immediately gives the exact fraction.",
    transfer: {
      setting: "At the school book fair",
      prompt:
        "A display rack holds 32 graphic novels, and 5/8 of them are purchased before noon. How many graphic novels were purchased?",
      choices: [
        "20 graphic novels",
        "24 graphic novels",
        "16 graphic novels",
      ],
      correct: 0,
    },
    show: {
      prompt:
        "Compute (3/5) × (5/9) and identify how the result reflects taking parts of a fraction.",
      choices: [
        "8/14, formed by adding numerators and denominators",
        "1/3, because 3 of 5 equal parts of 5/9 equals 15/45 = 1/3",
        "3/5, because multiplying by 5/9 leaves 3/5 unchanged",
      ],
      correct: 1,
      rubric: {
        what: "interpreting (a/b) × q as a parts of q split into b equal parts, equivalent to (a × q) ÷ b",
        notYet:
          "Divides by the numerator instead of the denominator or adds the fraction to the quantity.",
        partly:
          "Computes whole-number products like (2/3) × 18 accurately, yet hesitates when q is a fraction or is not divisible by b.",
        yes: "Models (a/b) × q cleanly via equal partitioning and (a × q) ÷ b for both whole-number and fractional quantities.",
      },
    },
  },

  "ccss.math.5.nf.b.4b": {
    materials:
      "unit-square transparency grids, colored pencils, and fractional-tiling mats",
    teach:
      "To find the area of a rectangle with fractional side lengths, tile a 1-by-1 unit square with unit-fraction tiles matching both denominators. Splitting the width into b equal columns and the height into d equal rows creates b × d tiny rectangles inside 1 square unit, each with area 1/(b × d). For a 2/3-ft by 4/5-ft mat, a 1-ft square splits into 3 × 5 = 15 tiles of 1/15 sq ft each; shading 2 columns and 4 rows covers 2 × 4 = 8 tiles, giving 8/15 sq ft—the exact product (2/3) × (4/5).",
    guided: {
      prompt:
        "A 1-meter square is split into 4 equal columns and 3 equal rows to tile a rectangle measuring 3/4 meter by 2/3 meter. How many unit-fraction tiles cover the rectangle, and what is the area of one tile?",
      choices: [
        "5 tiles, each with area 1/7 square meter",
        "6 tiles, each with area 1/12 square meter (total area 6/12 or 1/2 square meter)",
        "12 tiles, each with area 1/6 square meter",
      ],
      correct: 1,
      hint: "Multiply the denominators (4 × 3) to count tiles in 1 square meter, and the numerators (3 × 2) to count shaded tiles.",
    },
    practice: {
      prompt:
        "A ceramic accent tile measures 5/6 inch long by 1/2 inch wide. What is the area of the tile?",
      choices: ["6/8 square inch", "5/8 square inch", "5/12 square inch"],
      correct: 2,
    },
    sort: {
      prompt:
        "Match each rectangle's fractional dimensions to its unit-fraction tile count and exact area.",
      pairs: [
        ["1/2 unit by 1/3 unit", "1 tile of 1/6 → 1/6 sq unit"],
        ["3/4 unit by 1/5 unit", "3 tiles of 1/20 → 3/20 sq unit"],
        ["2/3 unit by 5/6 unit", "10 tiles of 1/18 → 5/9 sq unit"],
        ["3/5 unit by 3/4 unit", "9 tiles of 1/20 → 9/20 sq unit"],
      ],
    },
    check: {
      prompt:
        "A woven bookmark measures 3/4 foot long and 1/6 foot wide. If a 1-foot square is tiled with 1/4-ft by 1/6-ft tiles, how many tiles cover the bookmark and what is its area?",
      choices: [
        "3 tiles of 1/24 square foot each, giving 3/24 (or 1/8) square foot",
        "4 tiles of 1/10 square foot each, giving 4/10 square foot",
        "18 tiles of 1/24 square foot each, giving 3/4 square foot",
      ],
      correct: 0,
    },
    reteach:
      "Lay two shaded grids right on top of one 1-by-1 unit square: shade 3/5 vertically in blue, then shade 2/3 horizontally in yellow. The green double-shaded rectangle measures 3/5 by 2/3! Count the green boxes (3 × 2 = 6) out of the total grid boxes filling the unit square (5 × 3 = 15), showing directly why area = 6/15 = 2/5 square units.",
    transfer: {
      setting: "Planning a garden plot",
      prompt:
        "A rectangular herb plot measures 2 1/2 yards long and 3/4 yard wide. What is the area of the herb plot?",
      choices: [
        "2 3/8 square yards",
        "1 7/8 square yards",
        "1 5/8 square yards",
      ],
      correct: 1,
    },
    show: {
      prompt:
        "A rectangular sticker measures 4/5 inch by 3/8 inch. What is its area, and what unit-fraction tiles build it inside a 1-inch square?",
      choices: [
        "7/13 square inch, built from 1/13-square-inch tiles",
        "12/13 square inch, built from 1/40-square-inch tiles",
        "3/10 square inch (12/40), built from twelve 1/40-square-inch tiles",
      ],
      correct: 2,
      rubric: {
        what: "tiling fractional rectangles with unit-fraction squares and connecting tiled area to side-length multiplication",
        notYet:
          "Adds the two fractional side lengths instead of tiling or multiplying, or partitions only one edge of the unit square.",
        partly:
          "Multiplies side lengths to get a fraction, yet cannot identify the size of one unit-fraction tile inside the 1-by-1 square.",
        yes: "Tiles fractional rectangles accurately inside unit squares and proves the tiled count matches multiplying the side lengths.",
      },
    },
  },

  "ccss.math.5.nf.b.5": {
    materials:
      "stretching and shrinking number-line strips, scaling-factor sort cards, and 1-whole balance cards",
    teach:
      "Multiplication can be viewed as scaling—stretching, shrinking, or keeping a quantity the same size depending on how the scaling factor compares to 1. Multiplying a positive number by a factor greater than 1 stretches it (6 × 5/4 > 6). Multiplying by a factor equal to 1—including any fraction n/n like 4/4—keeps the exact same value (6 × 4/4 = 6). Multiplying by a positive factor less than 1 shrinks it (6 × 3/4 < 6). You can predict the comparison immediately without multiplying out!",
    guided: {
      prompt:
        "Without computing the exact product, compare 14 × (5/6) to 14.",
      choices: [
        "Greater than 14, because multiplication always enlarges a number",
        "Equal to 14, because 5 and 6 are consecutive numbers",
        "Less than 14, because 5/6 is less than 1 whole",
      ],
      correct: 2,
      hint: "Compare the scaling factor 5/6 to 1 whole before predicting the product's size.",
    },
    practice: {
      prompt: "Without multiplying out, compare (7/8) × (9/9) to 7/8.",
      choices: [
        "Equal to 7/8, because 9/9 is equivalent to 1",
        "Greater than 7/8, because 9 is greater than 8",
        "Less than 7/8, because both factors are written as fractions",
      ],
      correct: 0,
    },
    sort: {
      prompt:
        "Without computing exact products, sort each scaling expression by how its product compares to 12.",
      pairs: [
        ["12 × (7/4)", "Greater than 12"],
        ["12 × (5/8)", "Less than 12"],
        ["12 × (6/6)", "Equal to 12"],
        ["12 × 1 2/5", "Greater than 12"],
      ],
    },
    check: {
      prompt:
        "Which scaling factor makes the inequality 9 × ___ > 9 true?",
      choices: ["7/8", "8/7", "8/8"],
      correct: 1,
    },
    reteach:
      "Picture a photocopier's zoom scale on a 10-inch drawing. Printing at a scale of 1 (such as 5/5) produces an identical 10-inch copy. Setting the zoom to a fraction under 1 (like 3/4) shrinks the drawing below 10 inches. Setting the zoom above 1 (like 5/4 or 1 1/4) stretches the drawing beyond 10 inches. Always test the second factor against 1 first!",
    transfer: {
      setting: "Resizing a class recipe",
      prompt:
        "A soup recipe calls for 3/4 teaspoon of pepper. Chef Kai makes 2/3 of the recipe, while Chef Dana makes 4/3 of the recipe. Without calculating exact fractions, whose pot uses MORE than 3/4 teaspoon of pepper?",
      choices: [
        "Chef Kai, because 2/3 has a smaller denominator",
        "Both chefs use more than 3/4 teaspoon because both multiply",
        "Chef Dana, because 4/3 is greater than 1 while 2/3 is less than 1",
      ],
      correct: 2,
    },
    show: {
      prompt:
        "Why does multiplying 5/6 by 4/4 leave its value unchanged even though the written fraction becomes 20/24?",
      choices: [
        "Because 4/4 equals 1, scaling creates 4 times as many pieces that are each 1/4 as large",
        "Because multiplying any two fractions always yields an equivalent fraction",
        "Because 20/24 represents four times the quantity of 5/6",
      ],
      correct: 0,
      rubric: {
        what: "interpreting multiplication as scaling to predict product size relative to a factor without computing",
        notYet:
          "Assumes every product is larger than its starting factor even when multiplying by a fraction less than 1.",
        partly:
          "Predicts stretching and shrinking accurately with whole numbers, yet hesitates when scaling a fraction or multiplying by n/n.",
        yes: "Predicts whether a product is greater than, less than, or equal to a factor by comparing the multiplier to 1 and explains why.",
      },
    },
  },

  "ccss.math.5.nf.b.6": {
    materials:
      "fraction area-model grids, mixed-number conversion cards, and recipe/distance story boards",
    teach:
      "To solve real-world problems multiplying fractions and mixed numbers, predict the answer's size first, then rewrite any mixed number as an improper fraction (or draw a full area model) before multiplying. For example, if a bread recipe needs 1 3/4 cups of flour and Leo makes 2/3 of a batch, scaling predicts less than 1 3/4 cups. Convert 1 3/4 = 7/4, multiply (2/3) × (7/4) = 14/12 = 1 2/12 = 1 1/6 cups of flour, and confirm 1 1/6 < 1 3/4 with the right unit.",
    guided: {
      prompt:
        "A pitcher holds 2 1/4 liters of lemonade. During lunch, students drink 2/3 of the lemonade. How many liters of lemonade did the students drink?",
      choices: ["1 1/2 liters", "2 1/6 liters", "1 3/4 liters"],
      correct: 0,
      hint: "Rewrite 2 1/4 as 9/4 before multiplying by 2/3, and check that your answer is smaller than 2 1/4 liters.",
    },
    practice: {
      prompt:
        "A rectangular garden banner is 1 1/2 yards wide and 2 1/3 yards long. What is the area of the banner?",
      choices: [
        "2 1/6 square yards",
        "3 1/6 square yards",
        "3 1/2 square yards",
      ],
      correct: 2,
    },
    sort: {
      prompt:
        "Match each real-world fraction multiplication situation to its exact labeled answer.",
      pairs: [
        ["3/4 of a 2/5-mile trail", "3/10 mile"],
        ["1 1/2 times a 3/4-cup sauce recipe", "1 1/8 cups"],
        ["2/5 of a 3 1/3-pound bag of rice", "1 1/3 pounds"],
        ["2 1/4 yards by 1 1/3 yards of fabric", "3 square yards"],
      ],
    },
    check: {
      prompt:
        "A student computes 2 1/2 × 1 1/4 by multiplying 2 × 1 = 2 and 1/2 × 1/4 = 1/8 to get 2 1/8. Why is 2 1/8 too small, and what is the true product?",
      choices: [
        "The partial products 2 × 1 and 1/2 × 1/4 were added out of order; the true product is 2 3/8",
        "Two cross-products (2 × 1/4 and 1/2 × 1) were omitted; the true product is 3 1/8",
        "The denominators should be added first; the true product is 3 2/6",
      ],
      correct: 1,
    },
    reteach:
      "When multiplying two mixed numbers, never multiply only whole-by-whole and fraction-by-fraction—that drops two sections of the rectangle! Either sketch a 2-by-2 area box splitting 2 1/2 into (2 + 1/2) and 1 1/4 into (1 + 1/4) to sum all four cells (2 + 1/2 + 1/2 + 1/8 = 3 1/8), OR convert both mixed numbers into improper fractions first (5/2 × 5/4 = 25/8 = 3 1/8).",
    transfer: {
      setting: "At the trailhead map board",
      prompt:
        "A canyon loop measures 3 3/5 kilometers long. Maya hikes 5/6 of the loop before pausing at the overlook. How many kilometers has Maya hiked so far?",
      choices: [
        "3 1/2 kilometers",
        "2 1/2 kilometers",
        "3 kilometers",
      ],
      correct: 2,
    },
    show: {
      prompt:
        "A pancake recipe calls for 1 2/3 cups of milk per batch. Sam prepares 2 1/2 batches for a family breakfast. How many cups of milk does Sam need?",
      choices: ["4 1/6 cups", "2 1/3 cups", "3 5/6 cups"],
      correct: 0,
      rubric: {
        what: "solving real-world multiplication problems with fractions and mixed numbers using models or equations",
        notYet:
          "Multiplies whole parts with whole parts and fraction parts with fraction parts while omitting cross-products.",
        partly:
          "Sets up an area model or improper-fraction product accurately, yet slips when simplifying or labeling units.",
        yes: "Solves real-world fraction and mixed-number multiplication problems accurately with models or equations, units, and size checks.",
      },
    },
  },

  "ccss.math.5.nf.b.7a": {
    materials:
      "fraction-bar strips, gridded pan models, and multiplication-check cards",
    teach:
      "Dividing a unit fraction 1/b by a non-zero whole number c splits an already small piece into c even smaller equal shares—producing 1/(b × c) of the original whole. Suppose 1/3 of a lasagna pan remains and 4 people share that third equally. If all three thirds of the whole pan were cut into 4 slices each, the whole pan would contain 3 × 4 = 12 equal slices, so each person receives 1/12 of the whole pan: (1/3) ÷ 4 = 1/12. Always verify by multiplying back: 4 × (1/12) = 4/12 = 1/3.",
    guided: {
      prompt:
        "Half of a sheet cake (1/2) is sliced into 5 equal pieces. What fraction of the WHOLE cake is one piece, and which multiplication checks it?",
      choices: [
        "5/2 of the cake, because 5 ÷ 2 = 5/2",
        "1/10 of the cake, checked by 5 × (1/10) = 1/2",
        "1/7 of the cake, because 2 + 5 = 7",
      ],
      correct: 1,
      hint: "If both halves of the cake were split into 5 equal slices each, count how many slices make the whole cake.",
    },
    practice: {
      prompt: "Compute (1/4) ÷ 6 using a visual fraction-bar model.",
      choices: ["1/24", "6/4", "1/10"],
      correct: 0,
    },
    sort: {
      prompt:
        "Match each unit-fraction division expression to its quotient and verifying multiplication equation.",
      pairs: [
        ["(1/5) ÷ 3", "1/15 (since 3 × 1/15 = 1/5)"],
        ["(1/6) ÷ 2", "1/12 (since 2 × 1/12 = 1/6)"],
        ["(1/3) ÷ 5", "1/15 (since 5 × 1/15 = 1/3)"],
        ["(1/4) ÷ 4", "1/16 (since 4 × 1/16 = 1/4)"],
      ],
    },
    check: {
      prompt:
        "A student writes (1/8) ÷ 2 = 1/4 because 8 ÷ 2 = 4. Using a model, why is 1/4 impossible?",
      choices: [
        "Because 1/4 is smaller than 1/8",
        "Because eighths cannot be divided by even whole numbers",
        "Because splitting 1/8 into 2 equal parts produces a smaller piece (1/16), whereas 1/4 is larger than 1/8",
      ],
      correct: 2,
    },
    reteach:
      "Fold a paper strip to see why the denominator multiplies instead of dividing! Fold a strip into 3 equal thirds and shade 1/3. Keep it folded and fold twice more so each third splits into 4 equal slices. Unfold the whole strip and count every crease: 12 equal sections fill the whole strip, and one shaded slice is 1/12. Dividing a small fraction by a whole number greater than 1 always makes each share smaller.",
    transfer: {
      setting: "In the pottery studio",
      prompt:
        "One-fifth (1/5) of a block of stoneware clay is divided evenly among 4 sculptors. What fraction of the original full block of clay does each sculptor receive?",
      choices: ["1/20 of the block", "4/5 of the block", "1/9 of the block"],
      correct: 0,
    },
    show: {
      prompt:
        "Which equation accurately models dividing 1/6 of a garden bed into 3 equal herb strips, along with its multiplication check?",
      choices: [
        "(1/6) ÷ 3 = 1/2, checked by 3 × (1/2) = 1/6",
        "(1/6) ÷ 3 = 1/18, checked by 3 × (1/18) = 1/6",
        "(1/6) ÷ 3 = 3/6, checked by 3 × (3/6) = 1/6",
      ],
      correct: 1,
      rubric: {
        what: "dividing a unit fraction by a non-zero whole number using models and multiplication checks",
        notYet:
          "Divides the denominator by the whole number (producing a larger fraction) or multiplies the numerator by the whole number.",
        partly:
          "Computes 1/(b × c) accurately, yet struggles to explain why the share shrinks or write the verifying multiplication.",
        yes: "Models (1/b) ÷ c accurately to name the smaller unit fraction and verifies every quotient by multiplying back.",
      },
    },
  },

  "ccss.math.5.nf.b.7b": {
    materials:
      "whole-to-fraction tape bars, measuring cups, and number-line hop strips",
    teach:
      "Dividing a whole number by a unit fraction—a ÷ (1/b)—asks how many pieces of size 1/b fit inside a wholes. Since every 1 whole holds b copies of 1/b, a wholes hold a × b copies! For instance, 4 ÷ (1/3) asks how many 1/3-cup scoops fill 4 cups. Because 3 scoops fill each cup, 4 cups hold 4 × 3 = 12 scoops. Check with multiplication: 12 × (1/3) = 12/3 = 4 cups. Dividing by a unit fraction less than 1 produces a quotient larger than the starting whole number.",
    guided: {
      prompt:
        "How many 1/5-meter ribbon pieces can be cut from a 3-meter roll (3 ÷ 1/5)?",
      choices: ["3/5 of a piece", "8 pieces", "15 pieces"],
      correct: 2,
      hint: "Every 1 meter yields five 1/5-meter pieces; count how many pieces come from 3 meters.",
    },
    practice: {
      prompt:
        "What is the quotient of 6 ÷ (1/4), and which multiplication equation checks it?",
      choices: [
        "1 1/2, checked by 1 1/2 × 4 = 6",
        "24, checked by 24 × (1/4) = 6",
        "1/24, checked by 6 × (1/24) = 1/4",
      ],
      correct: 1,
    },
    sort: {
      prompt:
        "Match each whole-number-by-unit-fraction division to what its quotient counts.",
      pairs: [
        ["5 ÷ (1/2)", "10 halves fit inside 5 wholes"],
        ["4 ÷ (1/6)", "24 sixths fit inside 4 wholes"],
        ["7 ÷ (1/3)", "21 thirds fit inside 7 wholes"],
        ["3 ÷ (1/8)", "24 eighths fit inside 3 wholes"],
      ],
    },
    check: {
      prompt:
        "On a number line from 0 to 5, Mateo makes equal hops of 1/4 unit starting at 0 until he lands on 5. How many hops does Mateo take?",
      choices: ["20 hops", "1 1/4 hops", "9 hops"],
      correct: 0,
    },
    reteach:
      "Draw one rectangular bar for every whole number in the dividend! For 5 ÷ (1/3), sketch 5 separate whole bars and partition every single bar into 3 thirds. Count all thirds across the 5 bars: 3 + 3 + 3 + 3 + 3 = 15 thirds. Because each unit-fraction piece is smaller than 1 whole, you will always count MORE pieces than the whole number you started with.",
    transfer: {
      setting: "Filling smoothie bowls",
      prompt:
        "A café has 8 cups of toasted granola and sprinkles 1/6 cup onto every smoothie bowl. How many smoothie bowls can the café top?",
      choices: [
        "14 smoothie bowls",
        "48 smoothie bowls",
        "1 1/3 smoothie bowls",
      ],
      correct: 1,
    },
    show: {
      prompt:
        "A carpenter saws a 7-foot board into spice shelves that are each 1/2 foot long. Which equation and explanation accurately match this cut?",
      choices: [
        "7 ÷ (1/2) = 3 1/2 shelves, because half of 7 equals 3 1/2",
        "7 ÷ (1/2) = 1/14 shelf, because 7 × 2 = 14 belongs in the denominator",
        "7 ÷ (1/2) = 14 shelves, because each foot yields two 1/2-foot shelves and 14 × (1/2) = 7",
      ],
      correct: 2,
      rubric: {
        what: "dividing a whole number by a unit fraction, explaining what the quotient counts, and checking via multiplication",
        notYet:
          "Multiplies the whole number by the unit fraction (such as taking half of 7) instead of counting how many unit fractions fit.",
        partly:
          "Calculates a × b accurately, yet cannot explain what the whole-number quotient counts or write the inverse multiplication check.",
        yes: "Uses a model and multiplication check to compute a ÷ (1/b) accurately and explains how many unit-fraction parts fit inside a wholes.",
      },
    },
  },

  "ccss.math.5.nf.b.7c": {
    materials:
      "two-sided division story cards, pan and strip visual models, and unit-label reference strips",
    teach:
      "In real-world division stories with unit fractions, ask one anchor question first: 'What amount is being split or measured out?' That starting quantity is ALWAYS the dividend (first number). Compare two brownie stories: if 1/2 pan of brownies is shared equally by 3 friends, the 1/2 pan is split, so (1/2) ÷ 3 = 1/6 pan per friend. If 3 whole pans of brownies are cut into 1/2-pan gift boxes, the 3 pans are split into halves, so 3 ÷ (1/2) = 6 gift boxes. Always label the story's exact unit!",
    guided: {
      prompt:
        "Four teammates share 1/3 gallon of cold water equally after practice. Which equation and labeled answer match this story?",
      choices: [
        "(1/3) ÷ 4 = 1/12 gallon per teammate",
        "4 ÷ (1/3) = 12 gallons per teammate",
        "(1/3) × 4 = 1 1/3 gallons per teammate",
      ],
      correct: 0,
      hint: "Identify what is being divided up: the 1/3 gallon of water comes first, divided among 4 teammates.",
    },
    practice: {
      prompt:
        "A baker starts with 5 pounds of cookie dough and scoops 1/8 pound for each giant cookie. How many giant cookies can the baker bake?",
      choices: [
        "1/40 giant cookie",
        "40 giant cookies",
        "5/8 giant cookie",
      ],
      correct: 1,
    },
    sort: {
      prompt:
        "Match each everyday sharing or fitting story to its exact division equation and labeled answer.",
      pairs: [
        [
          "1/4 pie shared equally by 2 siblings",
          "(1/4) ÷ 2 = 1/8 pie each",
        ],
        [
          "2 pies sliced into 1/4-pie wedges",
          "2 ÷ (1/4) = 8 wedges",
        ],
        [
          "1/6 liter of paint split among 3 cups",
          "(1/6) ÷ 3 = 1/18 liter each",
        ],
        [
          "3 liters of paint poured in 1/6-liter jars",
          "3 ÷ (1/6) = 18 jars",
        ],
      ],
    },
    check: {
      prompt:
        "A science lab splits 1/2 kilogram of baking soda evenly across 6 experiment stations. How much baking soda does each station receive?",
      choices: ["12 kilograms", "3 kilograms", "1/12 kilogram"],
      correct: 2,
    },
    reteach:
      "Run a common-sense size check on every unit-fraction division story! If 5 hikers share 1/2 of a melon, could each hiker possibly receive 10 whole melons? Impossible—they started with less than ONE melon, so each share must be a tiny fraction (1/10 melon). Conversely, cutting 5 whole melons into 1/2-melon bowls MUST create more than 5 bowls (10 bowls). Put the starting amount first in your equation every time.",
    transfer: {
      setting: "Packing camp snacks",
      prompt:
        "A scout troop packs 6 bags of dried mango into trail pouches holding 1/3 bag each. How many trail pouches can the troop fill?",
      choices: [
        "18 trail pouches",
        "1/18 trail pouch",
        "2 trail pouches",
      ],
      correct: 0,
    },
    show: {
      prompt:
        "Compare two craft stories: Story A divides 1/4 meter of gold wire into 5 equal bracelet links. Story B cuts 5 meters of gold wire into 1/4-meter strips. Which pair of labeled answers solves Story A and Story B?",
      choices: [
        "Story A: 20 meters per link; Story B: 1/20 strip",
        "Story A: 1/20 meter per link; Story B: 20 strips",
        "Story A: 1 1/4 meters per link; Story B: 1 1/4 strips",
      ],
      correct: 1,
      rubric: {
        what: "distinguishing and solving real-world division problems with unit fractions and reporting story units",
        notYet:
          "Uses the same dividend-divisor order for both story types, producing whole-number shares from a fractional starting amount.",
        partly:
          "Solves one unit-fraction division type accurately, yet swaps dividend and divisor when both story types appear side by side.",
        yes: "Identifies the partitioned quantity in every story, solves both (1/b) ÷ c and a ÷ (1/b) accurately, and labels answers with story units.",
      },
    },
  },

  // =========================================================================
  // OPERATIONS AND ALGEBRAIC THINKING (3 skills)
  // =========================================================================

  "ccss.math.5.oa.a.1": {
    materials:
      "color-coded parentheses/bracket/brace strips, step-by-step evaluation mats, and order-of-operations cards",
    teach:
      "Grouping symbols—parentheses ( ), brackets [ ], and braces { }—tell you which part of a numerical expression to evaluate first. Always work from the innermost grouping outward while performing multiplication and division before addition and subtraction inside any layer. For example, to evaluate 2 × [15 - (4 + 3)], compute (4 + 3) = 7 first, then [15 - 7] = 8, and finally 2 × 8 = 16. Moving parentheses changes meaning and value: (6 + 4) × 3 = 30, whereas 6 + (4 × 3) = 18.",
    guided: {
      prompt:
        "Evaluate 4 × [18 - (5 + 7)] by working from the innermost grouping symbol outward.",
      choices: ["80", "24", "52"],
      correct: 1,
      hint: "Compute (5 + 7) first, subtract that sum from 18 inside the brackets, and multiply by 4 last.",
    },
    practice: {
      prompt:
        "Evaluate the nested numerical expression {24 ÷ [10 - (2 × 3)]} + 9.",
      choices: ["27", "11", "15"],
      correct: 2,
    },
    sort: {
      prompt:
        "Match each numerical expression containing grouping symbols to its exact evaluated value.",
      pairs: [
        ["(8 + 6) × 2", "28"],
        ["8 + (6 × 2)", "20"],
        ["3 × [12 - (9 - 5)]", "24"],
        ["[36 ÷ (4 + 2)] × 5", "30"],
      ],
    },
    check: {
      prompt:
        "Compare Expression A: (20 - 8) ÷ 4 + 2 and Expression B: 20 - (8 ÷ 4) + 2. How does moving the parentheses change the value?",
      choices: [
        "Expression A equals 5, while Expression B equals 20",
        "Expression A equals 2, while Expression B equals 16",
        "Both expressions equal 5 because the digits stay in the same order",
      ],
      correct: 0,
    },
    reteach:
      "Color-code nested groupings like a bullseye: highlight innermost ( ) yellow, middle [ ] green, and outer { } blue. Rewrite the full expression on a new line after completing ONE layer—replacing only the yellow group with its single value before touching green. Writing one clean funnel line per step keeps every outer operation intact.",
    transfer: {
      setting: "Budgeting a robotics build",
      prompt:
        "A robotics club has $60. They buy 3 sensor kits at $8 each and 2 wheel packs at $7 each, then split the remaining funds evenly between 2 battery accounts: {60 - [(3 × 8) + (2 × 7)]} ÷ 2. How much goes into each battery account?",
      choices: ["19 dollars", "11 dollars", "22 dollars"],
      correct: 1,
    },
    show: {
      prompt:
        "Where should parentheses be placed in 5 + 3 × 6 - 4 so that the expression evaluates to 44?",
      choices: [
        "5 + 3 × (6 - 4)",
        "(5 + 3) × (6 - 4)",
        "(5 + 3) × 6 - 4",
      ],
      correct: 2,
      rubric: {
        what: "evaluating numerical expressions with parentheses, brackets, and braces from innermost outward",
        notYet:
          "Computes strictly left to right while overlooking parentheses, brackets, or braces.",
        partly:
          "Evaluates single parentheses accurately, yet loses order when brackets or braces are nested around them.",
        yes: "Evaluates nested grouping symbols accurately from inside out and explains how moving parentheses changes an expression's value.",
      },
    },
  },

  "ccss.math.5.oa.a.2": {
    materials:
      "phrase-to-symbol translation cards, expression structure frames, and comparison scales",
    teach:
      "Numerical expressions record calculations clearly without requiring you to compute a final answer. When words say 'add 9 and 6, then multiply the sum by 4,' parentheses lock the addition first: 4 × (9 + 6). You can also read and compare expressions purely by structure, even with large numbers: 5 × (14,280 + 715) is automatically 5 times as large as 14,280 + 715, and (8,400 - 320) ÷ 2 is half as large as 8,400 - 320—no arithmetic required!",
    guided: {
      prompt:
        "Which numerical expression accurately translates the words: 'subtract 7 from 25, then divide the difference by 3'?",
      choices: ["25 - 7 ÷ 3", "(7 - 25) ÷ 3", "(25 - 7) ÷ 3"],
      correct: 2,
      hint: "Subtracting 7 from 25 places 25 first, and parentheses ensure the subtraction happens before dividing by 3.",
    },
    practice: {
      prompt:
        "Without computing either value, compare Expression P: 4 × (12,450 + 685) and Expression Q: 12,450 + 685.",
      choices: [
        "Expression P is 4 times as large as Expression Q",
        "Expression P is 4 more than Expression Q",
        "Expression Q is 4 times as large as Expression P",
      ],
      correct: 0,
    },
    sort: {
      prompt:
        "Match each verbal description to the numerical expression that records it accurately.",
      pairs: [
        ["Triple the sum of 11 and 9", "3 × (11 + 9)"],
        ["Add 9 to the product of 3 and 11", "(3 × 11) + 9"],
        ["Half of the difference of 40 and 12", "(40 - 12) ÷ 2"],
        ["Twelve less than the product of 4 and 10", "(4 × 10) - 12"],
      ],
    },
    check: {
      prompt:
        "Without evaluating, how does (6,720 + 415) - 150 compare to (6,720 + 415)?",
      choices: [
        "It is 150 times as small as (6,720 + 415)",
        "It is 150 less than (6,720 + 415)",
        "It is 150 greater than (6,720 + 415)",
      ],
      correct: 1,
    },
    reteach:
      "Cover the big parenthetical group with your thumb and call it 'the box'! Seeing 6 × [the box] beside [the box] shows instantly that the first expression is 6 times as large—never 6 more! When translating words into symbols, watch phrases like 'subtract X from Y' or 'X less than Y,' which both place Y first (Y - X), and wrap sums or differences in parentheses whenever another operation acts on the whole group.",
    transfer: {
      setting: "Writing a fundraiser plan",
      prompt:
        "Fifth graders sell 18 boxes of granola bars at $6 each and 12 boxes of pretzels at $5 each, then subtract $25 for booth supplies. Which expression records their net earnings without solving it?",
      choices: [
        "(18 + 12) × (6 + 5) - 25",
        "25 - (18 × 6) + (12 × 5)",
        "(18 × 6) + (12 × 5) - 25",
      ],
      correct: 2,
    },
    show: {
      prompt:
        "Without evaluating, which statement accurately compares 8 × (394 + 217) and 2 × (394 + 217)?",
      choices: [
        "8 × (394 + 217) is 4 times as large as 2 × (394 + 217)",
        "8 × (394 + 217) is 6 more than 2 × (394 + 217)",
        "8 × (394 + 217) is 6 times as large as 2 × (394 + 217)",
      ],
      correct: 0,
      rubric: {
        what: "writing numerical expressions from words and interpreting expression structure without evaluating",
        notYet:
          "Leaves out required parentheses or confuses 'k times as large' with 'k more than' when comparing expressions.",
        partly:
          "Writes simple two-step expressions accurately, yet slips on 'less than' order or comparing two scaled expressions.",
        yes: "Writes accurate numerical expressions with proper grouping and describes relationships between expressions cleanly without evaluating.",
      },
    },
  },

  "ccss.math.5.oa.b.3": {
    materials:
      "two-rule input-output tables, Quadrant I coordinate grids, and colored pattern strips",
    teach:
      "Two separate number rules can generate two parallel sequences whose corresponding terms form ordered pairs (x, y) to graph in Quadrant I. Suppose Pattern X starts at 0 and adds 3 (0, 3, 6, 9, 12) while Pattern Y starts at 0 and adds 6 (0, 6, 12, 18, 24). Pairing matching positions gives (0, 0), (3, 6), (6, 12), (9, 18), and (12, 24). Looking across every row reveals that each Pattern Y term is always 2 times its corresponding Pattern X term, and all points line up cleanly on a coordinate grid.",
    guided: {
      prompt:
        "Pattern A starts at 0 with rule 'add 2,' and Pattern B starts at 0 with rule 'add 8.' What are the first four ordered pairs (Pattern A, Pattern B)?",
      choices: [
        "(0, 0), (2, 8), (4, 16), (6, 24)",
        "(0, 0), (8, 2), (16, 4), (24, 6)",
        "(2, 8), (4, 10), (6, 12), (8, 14)",
      ],
      correct: 0,
      hint: "List four terms of Pattern A starting at 0 (adding 2) and four terms of Pattern B starting at 0 (adding 8), then pair them position by position.",
    },
    practice: {
      prompt:
        "Pattern X starts at 0 with rule 'add 4' (0, 4, 8, 12, and so on). Pattern Y starts at 0 with rule 'add 12' (0, 12, 24, 36, and so on). Which relationship holds across every pair of corresponding terms?",
      choices: [
        "Each Pattern Y term is 8 more than the corresponding Pattern X term",
        "Each Pattern X term is 3 times the corresponding Pattern Y term",
        "Each Pattern Y term is 3 times the corresponding Pattern X term",
      ],
      correct: 2,
    },
    sort: {
      prompt:
        "Match each pair of pattern rules (both starting at 0) to the relationship comparing Pattern Y to Pattern X.",
      pairs: [
        ["Pattern X: add 5; Pattern Y: add 10", "Y is always 2 times X"],
        ["Pattern X: add 3; Pattern Y: add 15", "Y is always 5 times X"],
        ["Pattern X: add 6; Pattern Y: add 3", "Y is always 1/2 of X"],
        ["Pattern X: add 4; Pattern Y: add 16", "Y is always 4 times X"],
      ],
    },
    check: {
      prompt:
        "Pattern M starts at 2 and adds 3 (2, 5, 8, 11, and so on), while Pattern N starts at 6 and adds 3 (6, 9, 12, 15, and so on). What is the 5th ordered pair (M, N), and what relationship links M and N?",
      choices: [
        "(14, 20), and N is always 3 times M",
        "(14, 18), and N is always 4 more than M",
        "(15, 18), and N is always 3 more than M",
      ],
      correct: 1,
    },
    reteach:
      "Make a three-column table labeled Position, X, and Y. Fill down the X column using only Rule X, fill down the Y column using only Rule Y, and test any across-row rule on AT LEAST three rows before deciding! For instance, looking only at (4, 12) might suggest 'add 8,' yet testing (8, 24) and (12, 36) proves the consistent relationship is 'multiply X by 3.'",
    transfer: {
      setting: "Tracking savings goals",
      prompt:
        "Starting at $0, Leo saves $5 each week (x-coordinate) while Maya saves $15 each week (y-coordinate). After graphing the weekly ordered pairs (0, 0), (5, 15), (10, 30), and (15, 45), what ordered pair appears when Leo has saved $35?",
      choices: ["(35, 70)", "(105, 35)", "(35, 105)"],
      correct: 2,
    },
    show: {
      prompt:
        "Pattern X starts at 0 and adds 6; Pattern Y starts at 0 and adds 2. Counting (0, 0) as the 1st term, what is the 4th ordered pair (X, Y) and how do corresponding terms compare?",
      choices: [
        "(18, 6), with every Pattern X term equal to 3 times its Pattern Y term",
        "(24, 8), with every Pattern X term equal to 4 more than its Pattern Y term",
        "(6, 18), with every Pattern Y term equal to 3 times its Pattern X term",
      ],
      correct: 0,
      rubric: {
        what: "generating two patterns from given rules, graphing corresponding ordered pairs, and stating their relationship",
        notYet:
          "Blends the two rules inside one sequence or guesses a relationship from one row without testing additional rows.",
        partly:
          "Generates both sequences and plots ordered pairs accurately, yet states only the down-column rules instead of the across-pattern relationship.",
        yes: "Generates both rule-based sequences accurately, graphs corresponding ordered pairs in Quadrant I, and proves the relationship linking paired terms.",
      },
    },
  },
};
