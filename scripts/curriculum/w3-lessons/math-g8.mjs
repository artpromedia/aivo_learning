/**
 * Wave 3 authored skill lessons — Math Grade 8 (31 skills).
 *
 * Compiled into `math-g8-lessons-fall-2026.ts` by
 * `scripts/curriculum/k12-9-wave3-lesson-packs.mjs`.
 */
export const lessons = {
  // =========================================================================
  // EXPRESSIONS AND EQUATIONS (11 skills)
  // =========================================================================

  "ccss.math.8.ee.a.1": {
    materials:
      "integer-exponent rule cards, base-power expansion strips, reciprocal fraction tiles, and dry-erase boards",
    teach:
      "Properties of integer exponents extend whole-number power rules seamlessly to zero and negative integers. When multiplying powers with the same base, add exponents (a^m × a^n = a^(m+n)); when dividing, subtract exponents (a^m / a^n = a^(m-n)); and when raising a power to a power, multiply exponents ((a^m)^n = a^(mn)). For any nonzero base a, a^0 = 1 and a^-n = 1 / a^n, meaning a negative exponent signals a reciprocal rather than a negative number. For example, 3^2 × 3^-5 = 3^(2 + (-5)) = 3^-3 = 1 / 3^3 = 1/27, and (2^3)^2 / 2^8 = 2^6 / 2^8 = 2^-2 = 1/4.",
    guided: {
      prompt:
        "Apply the product rule and negative-exponent rule to rewrite 5^4 × 5^-6 as an equivalent simplified fraction.",
      choices: ["1/25", "-25", "1/10"],
      correct: 0,
      hint: "Keep base 5, add the exponents 4 + (-6), and then turn the negative power into a positive power in the denominator.",
    },
    practice: {
      prompt:
        "Use the power-of-a-power rule and product rule to find the exact numerical value of (2^-3)^2 × 2^8.",
      choices: ["1/4 (or 2^-2)", "4 (or 2^2)", "16 (or 2^4)"],
      correct: 1,
    },
    sort: {
      prompt:
        "Match each expression containing integer exponents to its simplified numerical value.",
      pairs: [
        ["4^3 × 4^-5", "1/16"],
        ["(3^2)^-1", "1/9"],
        ["7^0 × 3^3", "27"],
        ["6^5 / 6^3", "36"],
      ],
    },
    check: {
      prompt:
        "Which power of 10 and value is equivalent to the quotient 10^-2 / 10^-5?",
      choices: [
        "10^-7 (or 1/10,000,000)",
        "10^-3 (or 1/1,000)",
        "10^3 (or 1,000)",
      ],
      correct: 2,
    },
    reteach:
      "Build a descending pattern table for base 2 to see why zero and negative exponents behave the way they do: 2^3 = 8, 2^2 = 4, 2^1 = 2, 2^0 = 1, 2^-1 = 1/2, and 2^-2 = 1/4. Each time the exponent drops by 1, the value divides by 2—so a negative exponent shrinks a positive base into a positive fraction, never a negative sign. When dividing negative exponents like 10^-2 / 10^-5, write out -2 - (-5) = -2 + 5 = 3 carefully before simplifying.",
    transfer: {
      setting: "In an acoustics studio",
      prompt:
        "An audio engineer compares two sound-intensity levels by computing the ratio 10^7 / 10^10. What simplified fraction equals this intensity ratio?",
      choices: ["1/1,000", "-1,000", "1/30"],
      correct: 0,
    },
    show: {
      prompt:
        "Simplify the nested exponential expression (3^2 × 3^-4)^2 and express the result as a unit fraction.",
      choices: ["1/27", "1/81", "-81"],
      correct: 1,
      rubric: {
        what: "applying integer-exponent properties to produce equivalent numerical expressions",
        notYet:
          "Multiplies bases by exponents, treats negative exponents as negative numbers, or adds exponents instead of multiplying on a power of a power.",
        partly:
          "Combines exponents with the product and quotient rules accurately, yet makes sign slips when subtracting negative exponents or rewriting reciprocals.",
        yes: "Applies product, quotient, power-of-a-power, zero, and negative-exponent laws accurately to produce equivalent simplified expressions.",
      },
    },
  },

  "ccss.math.8.ee.a.2": {
    materials:
      "perfect-square and perfect-cube reference grids, unit-square area tiles, cube models, and root-symbol cards",
    teach:
      "Square root (√) and cube root (∛) symbols represent solutions to equations of the form x² = p and x³ = p for positive rational p. Because both a positive number and its opposite produce the same positive square, x² = p has two real solutions, x = √p and x = -√p—for example, x² = 49 gives x = 7 or x = -7, and √(9/25) = 3/5. Cubing preserves sign, so x³ = p has exactly one real solution, x = ∛p—for instance, x³ = 64 gives x = 4. When p is not a perfect square, such as p = 2, √2 cannot be written as any ratio of integers and is irrational.",
    guided: {
      prompt:
        "Determine all real solutions to the squared equation x² = 81/16 using square roots of numerator and denominator.",
      choices: [
        "Only x = 9/4",
        "x = 81/32 and x = -81/32",
        "x = 9/4 and x = -9/4",
      ],
      correct: 2,
      hint: "Find √81 and √16 separately, and remember that squaring the negative of that fraction also produces 81/16.",
    },
    practice: {
      prompt:
        "Find the exact real solution to the cubic equation x³ = 125/8.",
      choices: ["5/2", "5/2 and -5/2", "25/4"],
      correct: 0,
    },
    sort: {
      prompt:
        "Match each root equation or radical on the left to its exact solution or number classification on the right.",
      pairs: [
        ["x² = 121", "x = 11 or x = -11"],
        ["x³ = 216", "x = 6"],
        ["√(4/49)", "2/7"],
        ["√2", "Irrational number"],
      ],
    },
    check: {
      prompt:
        "Which statement accurately evaluates and classifies both √2 and ∛64?",
      choices: [
        "Both √2 and ∛64 are irrational numbers",
        "√2 is irrational, while ∛64 equals the rational number 4",
        "√2 equals 1.4 exactly, while ∛64 equals 8",
      ],
      correct: 1,
    },
    reteach:
      "Link each root symbol to geometry: √p gives the side length of a square whose area is p, while ∛p gives the edge length of a cube whose volume is p. Memorizing small perfect squares up to 15² = 225 and small perfect cubes up to 6³ = 216 makes fraction roots immediate. For algebra equations, run a quick sign check: even powers (x² = p) accept both + and - roots, whereas odd powers (x³ = p) match only the original sign.",
    transfer: {
      setting: "In a ceramics workshop",
      prompt:
        "A cubical kiln mold holds 343 cubic inches of clay (s³ = 343), and a square floor tile has an area of 2 square feet (w² = 2). What are the exact positive edge lengths s and w?",
      choices: [
        "s = 7 in and w = 1 ft",
        "s = 18.5 in and w = √2 ft",
        "s = 7 in and w = √2 ft",
      ],
      correct: 2,
    },
    show: {
      prompt:
        "Solve x³ = 1/27 for x, and state whether the positive solution y to y² = 2 is rational or irrational.",
      choices: [
        "x = 1/3, and y = √2 is irrational",
        "x = 1/9, and y = √2 is rational",
        "x = 1/3 or -1/3, and y = √2 is rational",
      ],
      correct: 0,
      rubric: {
        what: "solving x² = p and x³ = p with root symbols, evaluating perfect roots, and recognizing irrational roots",
        notYet:
          "Divides by 2 or 3 instead of taking square or cube roots, or treats non-perfect roots like √2 as exact terminating decimals.",
        partly:
          "Evaluates positive perfect square and cube roots accurately, yet omits the negative solution to x² = p or misclassifies irrational roots.",
        yes: "Solves both x² = p and x³ = p accurately, evaluates rational perfect roots, and distinguishes irrational roots such as √2.",
      },
    },
  },

  "ccss.math.8.ee.a.3": {
    materials:
      "powers-of-ten place-value charts, cosmic-to-microscopic scale cards, decimal-shift sliders, and dry-erase boards",
    teach:
      "Very large and very small measurements are easier to grasp and compare when estimated as a single digit times an integer power of 10. Round the leading digit and count decimal shifts: a population of 328,000,000 rounds to 3 × 10^8, while a strand thickness of 0.000041 meters rounds to 4 × 10^-5 meters. To find roughly how many times as large one quantity is than another, divide the single-digit factors and subtract the powers of 10—for example, (8 × 10^9) ÷ (2 × 10^7) = 4 × 10^2 = 400 times as large.",
    guided: {
      prompt:
        "Round 6,890,000,000 to a single digit times an integer power of 10.",
      choices: ["7 × 10^8", "7 × 10^9", "6 × 10^10"],
      correct: 1,
      hint: "Round 6.89 to the nearest single digit first, then count how many places the decimal point shifts from the end of 6,890,000,000.",
    },
    practice: {
      prompt:
        "Express the tiny measurement 0.00000812 as a single digit times an integer power of 10.",
      choices: ["8 × 10^-5", "8 × 10^-7", "8 × 10^-6"],
      correct: 2,
    },
    sort: {
      prompt:
        "Match each extreme standard-form measurement to its closest single-digit-times-power-of-10 estimate.",
      pairs: [
        ["394,000,000 meters", "4 × 10^8 meters"],
        ["0.00048 grams", "5 × 10^-4 grams"],
        ["2,140,000 residents", "2 × 10^6 residents"],
        ["0.00000091 seconds", "9 × 10^-7 seconds"],
      ],
    },
    check: {
      prompt:
        "Metro Area A has about 6 × 10^6 residents and Town B has about 3 × 10^4 residents. Roughly how many times as large is Metro Area A's population as Town B's?",
      choices: [
        "200 times as large",
        "20 times as large",
        "2,000 times as large",
      ],
      correct: 0,
    },
    reteach:
      "Count decimal hops rather than just counting zeros, because digits other than zero also occupy place-value slots. For a huge number like 7,000,000,000, moving the decimal left 9 hops leaves one digit (7) in front, giving 7 × 10^9. For a tiny decimal like 0.000008, moving the decimal right 6 hops lands directly after the 8, giving 8 × 10^-6. When dividing two powers of 10 with negative exponents, double-check signs: 10^-6 ÷ 10^-8 = 10^(-6 - (-8)) = 10^2 = 100.",
    transfer: {
      setting: "In a microbiology lab",
      prompt:
        "A red blood cell measures about 8 × 10^-6 meters across and a virus particle measures about 2 × 10^-8 meters across. About how many times wider is the red blood cell than the virus?",
      choices: ["40 times wider", "400 times wider", "4,000 times wider"],
      correct: 1,
    },
    show: {
      prompt:
        "Earth's mass is about 6 × 10^24 kg and Mars's mass is about 6 × 10^23 kg, while a dust speck weighs 0.0000029 kg. How many times as massive is Earth as Mars, and how is the dust speck best estimated?",
      choices: [
        "100 times as massive; 3 × 10^-5 kg",
        "10 times as massive; 3 × 10^-7 kg",
        "10 times as massive; 3 × 10^-6 kg",
      ],
      correct: 2,
      rubric: {
        what: "estimating extreme quantities as single digits times powers of 10 and comparing orders of magnitude",
        notYet:
          "Counts only trailing or leading zeros instead of decimal shifts, or compares quantities by subtracting coefficients rather than dividing.",
        partly:
          "Writes large positive powers of 10 accurately, yet is off by one place on negative exponents or exponent-subtraction signs when comparing.",
        yes: "Estimates both very large and very small quantities accurately as a single digit times a power of 10 and computes multiplicative comparisons.",
      },
    },
  },

  "ccss.math.8.ee.a.4": {
    materials:
      "scientific-notation operation mats, unit-conversion reference cards, scientific calculator displays, and dry-erase boards",
    teach:
      "Proper scientific notation writes any positive number as a × 10^n where 1 ≤ a < 10 and n is an integer. To multiply or divide, operate on the decimal factors and add or subtract the exponents, then re-normalize if the front factor leaves [1, 10)—for instance, (4 × 10^5)(3 × 10^4) = 12 × 10^9 = 1.2 × 10^10. To add or subtract—even when one number is written in ordinary decimal form—match the powers of 10 first: 2.5 × 10^4 + 3,000 = 2.5 × 10^4 + 0.3 × 10^4 = 2.8 × 10^4. Technology often displays scientific notation with E, so 8.5E-7 means 8.5 × 10^-7, and choosing sensible units keeps measurements readable.",
    guided: {
      prompt:
        "Multiply (2.4 × 10^5) × (5 × 10^3) and normalize the product into proper scientific notation.",
      choices: ["1.2 × 10^9", "1.2 × 10^8", "12 × 10^15"],
      correct: 0,
      hint: "Compute 2.4 × 5 = 12 and 10^5 × 10^3 = 10^8 first, then adjust 12 × 10^8 so the leading factor lies between 1 and 10.",
    },
    practice: {
      prompt:
        "Evaluate the mixed-form sum 4.6 × 10^5 + 32,000 and write the final answer in proper scientific notation.",
      choices: ["7.8 × 10^5", "4.92 × 10^5", "4.92 × 10^9"],
      correct: 1,
    },
    sort: {
      prompt:
        "Match each scientific-notation calculation or calculator readout to its equivalent value in proper scientific notation.",
      pairs: [
        ["(9.6 × 10^8) ÷ (3 × 10^3)", "3.2 × 10^5"],
        ["(2 × 10^-3) × (6 × 10^-2)", "1.2 × 10^-4"],
        ["7.4 × 10^4 - 5,000", "6.9 × 10^4"],
        ["Calculator display 8.5E-7", "8.5 × 10^-7"],
      ],
    },
    check: {
      prompt:
        "Geologists measure a continental plate drifting 3.5 × 10^-5 kilometers per year. Which converted unit produces the clearest everyday measurement?",
      choices: [
        "Kilometers per century (0.0035 km/century)",
        "Meters per second (1.1 × 10^-9 m/s)",
        "Millimeters per year (35 mm/year)",
      ],
      correct: 2,
    },
    reteach:
      "Separate the rules by operation so they never collide. Multiplication and division work directly across different powers of 10 (multiply or divide front numbers, add or subtract exponents). Addition and subtraction require matching exponents first, just like lining up place values in column addition. Finish every calculation with a normalization scan: if the front factor is 10 or larger, shift its decimal left once and add 1 to the exponent; if it is under 1, shift right once and subtract 1.",
    transfer: {
      setting: "At a space observatory",
      prompt:
        "A radar pulse travels at 3 × 10^5 kilometers per second. Express the total kilometers the pulse travels in 400 seconds in proper scientific notation.",
      choices: ["1.2 × 10^8 km", "1.2 × 10^7 km", "7 × 10^7 km"],
      correct: 0,
    },
    show: {
      prompt:
        "Divide 4.5 × 10^-3 by the standard decimal 900 and report the quotient in proper scientific notation.",
      choices: ["5 × 10^-5", "5 × 10^-6", "5 × 10^-4"],
      correct: 1,
      rubric: {
        what: "computing with numbers in scientific and decimal notation, normalizing results, and selecting appropriate units",
        notYet:
          "Adds or multiplies exponents regardless of operation, leaves leading coefficients outside [1, 10), or adds unaligned powers of 10 directly.",
        partly:
          "Executes multiplication and division rules accurately, yet shifts the exponent in the wrong direction when normalizing coefficients below 1 or above 10.",
        yes: "Performs all four operations with scientific and decimal notation accurately, normalizes answers cleanly, interprets technology notation, and selects sensible units.",
      },
    },
  },

  "ccss.math.8.ee.b.5": {
    materials:
      "first-quadrant coordinate grids, transparent straightedges, multi-format rate comparison cards, and dry-erase boards",
    teach:
      "Every proportional relationship y = kx graphs as a straight line passing through the origin (0, 0), and the line's slope k = y / x equals the unit rate. Because steepness reflects the unit rate directly, comparing two proportional relationships presented in different formats—such as an equation, a table, a graph, and a verbal description—means finding each relationship's unit rate in identical units. For instance, if Pump A's line passes through (0, 0) and (4, 30), its unit rate is 30 / 4 = 7.5 gallons per minute; compared with Pump B's rule y = 6.8x, Pump A has the steeper graph and greater flow rate.",
    guided: {
      prompt:
        "A proportional graph passes through (0, 0) and (6, 27), where x is hours and y is miles biked. What is the slope of the line and its unit-rate meaning?",
      choices: [
        "Slope 6/27, representing hours per mile",
        "Slope 21, representing total extra miles",
        "Slope 4.5, representing 4.5 miles per hour",
      ],
      correct: 2,
      hint: "Compute rise over run from (0, 0) to (6, 27) by dividing y by x, and keep the label miles per hour.",
    },
    practice: {
      prompt:
        "Printer A prints according to y = 18x pages in x minutes, while Printer B's table lists (3, 48) and (5, 80) pages. Which printer has the greater unit rate, and by how much?",
      choices: [
        "Printer A by 2 pages per minute",
        "Printer B by 2 pages per minute",
        "Printer B by 30 pages per minute",
      ],
      correct: 0,
    },
    sort: {
      prompt:
        "Match each proportional representation on the left to its exact slope (unit rate) on the right.",
      pairs: [
        ["Line through (0, 0) and (8, 20)", "2.5"],
        ["Equation y = 3.25x", "3.25"],
        ["Table with (4, 18) and (10, 45)", "4.5"],
        ["36 liters pumped in 15 minutes", "2.4"],
      ],
    },
    check: {
      prompt:
        "Train X follows d = 68t miles in t hours, while Train Y's proportional graph runs through (0, 0) and (2.5, 180). Which train maintains the greater constant rate?",
      choices: [
        "Train X because 68 exceeds 2.5",
        "Train Y at 72 miles per hour compared to 68 miles per hour",
        "Both trains move at the exact same rate",
      ],
      correct: 1,
    },
    reteach:
      "Put every proportional relationship on equal footing by translating it to the single number sitting at x = 1: that y-value IS both the unit rate and the slope. From an equation y = kx, read k directly; from a graph or table, pick one clean point (x, y) other than the origin and divide y by x (never x by y). Checking the units 'y-units per 1 x-unit' guards against flipping the fraction.",
    transfer: {
      setting: "In a community garden",
      prompt:
        "Drip Line 1 delivers y = 1.4x gallons over x minutes, while Drip Line 2's proportional graph passes through (0, 0) and (5, 6.25). Over a 20-minute watering cycle, which line delivers more water and how much more?",
      choices: [
        "Drip Line 2 delivers 3 more gallons",
        "Drip Line 1 delivers 0.15 more gallons",
        "Drip Line 1 delivers 3 more gallons",
      ],
      correct: 2,
    },
    show: {
      prompt:
        "Solar Panel P generates 42 watt-hours in 6 hours proportionally, whereas Solar Panel Q's graph passes through (0, 0) and (4, 34). Compare their slopes to identify which panel outputs more energy per hour.",
      choices: [
        "Panel Q has the steeper slope of 8.5 Wh per hour versus 7 Wh per hour",
        "Panel P has the steeper slope of 7 Wh per hour versus 6 Wh per hour",
        "Panel P has the steeper slope because 42 is larger than 34",
      ],
      correct: 0,
      rubric: {
        what: "graphing proportional relationships, interpreting unit rate as slope, and comparing representations",
        notYet:
          "Compares raw totals without dividing by x, or computes run over rise (x / y) instead of unit rate (y / x).",
        partly:
          "Finds the unit rate from equations and tables accurately, yet misreads decimal coordinates on a graph or overlooks differing time intervals.",
        yes: "Interprets slope accurately as unit rate across graphs, tables, equations, and descriptions, and compares proportional relationships reliably.",
      },
    },
  },

  "ccss.math.8.ee.b.6": {
    materials:
      "four-quadrant coordinate grids, right slope-triangle cutouts, colored straightedges, and similarity proof mats",
    teach:
      "Why does any pair of distinct points on a non-vertical straight line give the exact same slope? Sketch right triangles beneath two segments of the line with horizontal and vertical legs parallel to the axes. Because horizontal lines are parallel and vertical lines are parallel, corresponding acute angles are congruent, so the right triangles are similar by AA similarity—forcing their rise-to-run leg ratios to be identical everywhere on the line. Applying this constant slope m to a slope triangle from (0, 0) to (x, y) yields y / x = m, or y = mx; applying it from (0, b) to (x, y) yields (y - b) / x = m, which rearranges directly into y = mx + b.",
    guided: {
      prompt:
        "Right slope triangle ABC on a line has horizontal leg 4 and vertical leg 6, while a larger slope triangle DEF on the same line has horizontal leg 10. Why can we find DEF's vertical leg, and what is it?",
      choices: [
        "The triangles are congruent, so the vertical leg is 6",
        "The triangles are similar, so the vertical leg is 15",
        "The vertical leg increases by 6, so the vertical leg is 12",
      ],
      correct: 1,
      hint: "Set up a proportion equating rise over run for the two similar slope triangles: 6 / 4 = v / 10.",
    },
    practice: {
      prompt:
        "A line crosses the y-axis at (0, 5) with constant slope m = -3. Which equation follows directly from setting the slope triangle ratio (y - 5) / (x - 0) equal to -3?",
      choices: ["y = 5x - 3", "y = -3x - 5", "y = -3x + 5"],
      correct: 2,
    },
    sort: {
      prompt:
        "Match each step in the similar-triangles slope explanation to the algebraic or geometric conclusion it establishes.",
      pairs: [
        [
          "Horizontal and vertical legs form congruent angles with the line",
          "Any two slope triangles on the line are similar",
        ],
        [
          "Corresponding legs of similar triangles share one ratio",
          "Rise divided by run is constant everywhere on the line",
        ],
        [
          "Slope triangle from (0, 0) to (x, y) has ratio y / x = m",
          "Derives y = mx",
        ],
        [
          "Slope triangle from (0, b) to (x, y) has ratio (y - b) / x = m",
          "Derives y = mx + b",
        ],
      ],
    },
    check: {
      prompt:
        "Points (-2, 1), (2, 4), and (10, 10) lie along the same line. Which pair of rise-to-run ratios verifies the similarity of their two adjacent slope triangles?",
      choices: [
        "3/4 and 6/8, which both simplify to 3/4",
        "4/3 and 8/6, which both simplify to 4/3",
        "3/4 and 10/10, which give different slopes",
      ],
      correct: 0,
    },
    reteach:
      "Picture a straight ramp fitted with staircase steps of different widths: a tiny step (run 2, rise 3) and a triple-size step (run 6, rise 9) fit snugly under the same straight ramp because their angles match identically. Scaling the horizontal leg always scales the vertical leg by the exact same multiplier, keeping rise/run fixed at m. Starting one leg at the y-intercept (0, b) makes the vertical leg y - b and the horizontal leg x, turning (y - b) / x = m into y = mx + b in two quick algebra steps.",
    transfer: {
      setting: "At an architectural studio",
      prompt:
        "An accessibility ramp rises 2 feet over a 24-foot horizontal run, and a blueprint detail shows a straight 9-foot horizontal section of the same ramp. Using similar slope triangles, what vertical rise spans that 9-foot section?",
      choices: ["1.25 feet", "0.75 feet", "0.5 feet"],
      correct: 1,
    },
    show: {
      prompt:
        "A straight line passes through (0, -4) and (6, 5). Using similar slope triangles linking (0, -4) to any point (x, y) on the line, write the derived linear equation.",
      choices: ["y = (2/3)x - 4", "y = (3/2)x + 4", "y = (3/2)x - 4"],
      correct: 2,
      rubric: {
        what: "explaining constant slope using similar triangles and deriving y = mx and y = mx + b",
        notYet:
          "Claims slope changes depending on which points are selected, or swaps slope m and y-intercept b when deriving the equation.",
        partly:
          "Computes matching rise-to-run ratios numerically for two point pairs, yet omits how triangle similarity guarantees the invariance or slips on signs in y - b.",
        yes: "Uses AA similarity of slope triangles to explain why slope is constant everywhere on a line and derives y = mx and y = mx + b accurately.",
      },
    },
  },

  "ccss.math.8.ee.c.7a": {
    materials:
      "equation-sorting cards, balance-scale diagrams, color-coded variable/constant strips, and dry-erase boards",
    teach:
      "Simplifying a one-variable linear equation reveals exactly how many solutions exist by reducing it to one of three canonical outcomes. When variable terms do not cancel, the equation simplifies to x = a (such as 5x - 3 = 2x + 9, giving x = 4), meaning exactly one solution. When variable terms cancel and leave a true numerical identity a = a (such as 2(3x + 4) = 6x + 8, giving 8 = 8), every real number satisfies the equation—infinitely many solutions. When variable terms cancel and leave a contradiction a = b with a ≠ b (such as 4x + 5 = 4x - 1, giving 5 = -1), no number makes it true—no solution.",
    guided: {
      prompt:
        "Expand and simplify 3(2x - 5) = 6x - 15 to identify how many solutions the equation has.",
      choices: [
        "Infinitely many solutions",
        "Exactly one solution",
        "No solution",
      ],
      correct: 0,
      hint: "Distribute 3 on the left side first, then compare both the x-terms and the constant terms on each side.",
    },
    practice: {
      prompt:
        "Simplify both sides of 4(x + 3) - x = 3x + 7 to determine its solution count.",
      choices: [
        "Infinitely many solutions",
        "No solution",
        "One solution (x = 5)",
      ],
      correct: 1,
    },
    sort: {
      prompt:
        "Classify each linear equation by whether simplifying it produces one solution, infinitely many solutions, or no solution.",
      pairs: [
        ["5x + 2 = 3x + 10", "One solution"],
        ["2(4x - 3) = 8x - 6", "Infinitely many solutions"],
        ["7x - 4 = 7x + 9", "No solution"],
        ["9 - 2x = 2x - 9", "One solution"],
      ],
    },
    check: {
      prompt:
        "For which constant values of c will the linear equation 5x + c = 5x + 11 have no solution?",
      choices: ["Only c = 11", "Only c = 0", "Any number c except 11"],
      correct: 2,
    },
    reteach:
      "Compare the simplified left and right sides as mx + b expressions before solving further. If the x-coefficients differ (like 5x and 3x), subtracting the smaller one leaves a nonzero coefficient, guaranteeing one exact answer—even if that answer turns out to be x = 0! Only when the x-coefficients match identically do the x-terms vanish: matching constants mean every x works (identity), while unequal constants mean no x can ever balance the equation.",
    transfer: {
      setting: "Comparing two print-shop quotes",
      prompt:
        "Print Shop A charges 4x + 18 dollars for x banners, while Print Shop B charges 2(2x + 9) dollars. For how many banner quantities x do the two shops charge identical totals?",
      choices: [
        "Every quantity of banners (infinitely many solutions)",
        "No quantity of banners (no solution)",
        "Exactly one quantity (9 banners)",
      ],
      correct: 0,
    },
    show: {
      prompt:
        "Determine the constant k that causes the equation k(x + 4) = 3x + 12 to have infinitely many solutions.",
      choices: ["k = 4", "k = 3", "k = 12"],
      correct: 1,
      rubric: {
        what: "identifying whether a linear equation has one, infinitely many, or no solutions via equivalent forms",
        notYet:
          "Stops whenever variable terms cancel or confuses x = 0 with having no solution.",
        partly:
          "Distinguishes identities from contradictions after simplifying, yet struggles to choose a parameter that forces a desired solution count.",
        yes: "Simplifies linear equations accurately into x = a, a = a, or a = b forms and explains or constructs each solution case reliably.",
      },
    },
  },

  "ccss.math.8.ee.c.7b": {
    materials:
      "multi-step equation checklists, fraction-clearing reference strips, algebra tiles, and dry-erase boards",
    teach:
      "Multi-step linear equations with rational coefficients yield to an organized sequence of inverse operations: distribute to clear parentheses, multiply every term by the least common denominator if fractions appear, combine like terms on each side, move variable terms to one side and constants to the other, and divide by the remaining coefficient. For example, solving (1/2)(6x - 8) = 2x + 5 starts by distributing to 3x - 4 = 2x + 5, subtracting 2x gives x - 4 = 5, and adding 4 yields x = 9. Substituting back verifies both sides: (1/2)(54 - 8) = 23 and 2(9) + 5 = 23.",
    guided: {
      prompt:
        "Distribute and collect like terms to solve 4(2x - 3) + 5 = 3x + 18 for x.",
      choices: ["x = 3", "x = 7", "x = 5"],
      correct: 2,
      hint: "Simplify 4(2x - 3) + 5 to 8x - 7 first, then subtract 3x from both sides and add 7 to both sides.",
    },
    practice: {
      prompt:
        "Find the exact solution to the rational-coefficient equation (2/3)x - 4 = (1/2)x + 1.",
      choices: ["x = 30", "x = 18", "x = 15"],
      correct: 0,
    },
    sort: {
      prompt:
        "Match each multi-step linear equation to the exact value of x that makes both sides equal.",
      pairs: [
        ["3(x - 4) = 2x + 5", "x = 17"],
        ["0.5x + 3.2 = 1.1x - 1.6", "x = 8"],
        ["(3/4)(8x + 4) = 27", "x = 4"],
        ["5 - 2(x + 1) = 13", "x = -5"],
      ],
    },
    check: {
      prompt:
        "Solve -3(x - 6) + 2x = 4(x - 3) + 5 by distributing carefully and collecting like terms.",
      choices: ["x = -5", "x = 5", "x = 1"],
      correct: 1,
    },
    reteach:
      "Two quick checkpoints prevent almost every algebra slip. First, whenever a negative sign sits before parentheses—like -3(x - 6)—draw arrows to both terms so you get -3x + 18 rather than -3x - 18. Second, if you clear fractions by multiplying by a common denominator (such as 6), multiply EVERY term on both sides, including whole-number constants. Finish by plugging your number into the original equation to confirm both sides match.",
    transfer: {
      setting: "Organizing a band fundraiser",
      prompt:
        "Jazz Club starts with $45 and earns $6.50 per ticket, while Choir starts with $90 and earns $4.25 per ticket, modeled by 45 + 6.5t = 90 + 4.25t. After how many tickets t do both groups hold equal funds?",
      choices: ["15 tickets", "25 tickets", "20 tickets"],
      correct: 2,
    },
    show: {
      prompt:
        "Solve (3/5)(10w - 15) - 2w = 7 - 4w for the variable w.",
      choices: ["w = 2", "w = -2", "w = 4"],
      correct: 0,
      rubric: {
        what: "solving multi-step one-variable linear equations with rational coefficients",
        notYet:
          "Combines terms across the equals sign without inverse operations or omits distributing to the second term inside parentheses.",
        partly:
          "Solves integer-coefficient equations accurately, yet slips on negative distribution or leaves whole numbers unscaled when clearing fractions.",
        yes: "Distributes, clears rational coefficients, collects like terms, isolates the variable accurately, and verifies the solution in the original equation.",
      },
    },
  },

  "ccss.math.8.ee.c.8a": {
    materials:
      "four-quadrant coordinate grids, dual-color pencils, ordered-pair verification tables, and dry-erase boards",
    teach:
      "Every point (x, y) plotted on a linear graph is a pair of numbers that satisfies that line's equation. When two linear equations are graphed on the same coordinate plane, a point where the two lines cross lies on BOTH graphs at once—meaning its coordinates make BOTH equations true simultaneously. For example, y = 2x + 1 and y = -x + 7 intersect at (2, 5) because 2(2) + 1 = 5 and -2 + 7 = 5. Any point lying on only one line satisfies just that single equation and is not a solution to the system.",
    guided: {
      prompt:
        "Lines y = 3x - 2 and y = x + 4 are plotted on the same grid. Which ordered pair is their intersection point and solution to the system?",
      choices: ["(2, 6)", "(3, 7)", "(4, 8)"],
      correct: 1,
      hint: "Substitute each candidate (x, y) into both y = 3x - 2 and y = x + 4 to find the pair that makes both equations true.",
    },
    practice: {
      prompt:
        "Why is the ordered pair (4, 1) NOT a solution to the system x + y = 5 and 2x - y = 4?",
      choices: [
        "Because it makes both equations false when substituted",
        "Because x is larger than y in the ordered pair",
        "Because it makes x + y = 5 true but makes 2x - y = 4 false",
      ],
      correct: 2,
    },
    sort: {
      prompt:
        "Match each graphical arrangement of two lines or a point to its algebraic meaning for a linear system.",
      pairs: [
        [
          "Lines cross at exactly one point (p, q)",
          "Unique solution (p, q) satisfies both equations",
        ],
        [
          "Lines are parallel with different y-intercepts",
          "No ordered pair satisfies both equations",
        ],
        [
          "Both equations graph as the exact same line",
          "Every point on the line satisfies both equations",
        ],
        [
          "Point lies on Line 1 but not on Line 2",
          "Satisfies only one equation, not the system",
        ],
      ],
    },
    check: {
      prompt:
        "Which ordered pair marks the single crossing point of the graphed lines y = -2x + 11 and y = 0.5x + 1?",
      choices: ["(4, 3)", "(2, 7)", "(6, 4)"],
      correct: 0,
    },
    reteach:
      "Imagine each linear equation as a club membership list containing all (x, y) pairs that make it true; graphing the line draws its entire membership across the coordinate plane. A solution to a system of two equations is a point that belongs to BOTH clubs simultaneously—visually, the exact intersection point where the two lines touch. Testing a candidate point in only one equation is never enough; always verify both.",
    transfer: {
      setting: "Mapping two park trails",
      prompt:
        "On a park coordinate map, North Trail follows y = x + 2 and Ridge Trail follows y = -2x + 14. At which coordinates do the two trails intersect for a shared trailhead sign?",
      choices: ["(3, 5)", "(4, 6)", "(5, 4)"],
      correct: 1,
    },
    show: {
      prompt:
        "Two graphed lines intersect at the point (-2, 5). Which system of two linear equations has (-2, 5) as its exact solution?",
      choices: [
        "y = 2x + 9 and y = x + 3",
        "x + y = 7 and y = -2x + 1",
        "y = -3x - 1 and x + y = 3",
      ],
      correct: 2,
      rubric: {
        what: "explaining and verifying that a system's solution is the intersection point satisfying both equations",
        notYet:
          "Checks a candidate ordered pair in only one equation or confuses a single line's intercept with the intersection point.",
        partly:
          "Identifies intersection points on clear graphs, yet slips when substituting negative coordinates to verify both equations algebraically.",
        yes: "Explains clearly why an intersection point satisfies both equations simultaneously and verifies solutions accurately across graphs and algebra.",
      },
    },
  },

  "ccss.math.8.ee.c.8b": {
    materials:
      "substitution and elimination workmats, coordinate graphing grids, system-inspection sorting cards, and dry-erase boards",
    teach:
      "Algebraic methods find exact solutions to simultaneous linear equations even when lines cross off grid marks. Use substitution when one variable is already isolated—for example, plugging y = 2x - 1 into 3x + y = 14 gives 5x - 1 = 14, so x = 3 and y = 5. Use elimination when coefficients align so adding or subtracting cancels a variable cleanly—adding x + y = 11 and x - y = 3 gives 2x = 14, so x = 7 and y = 4. Always inspect first: identical slopes with different intercepts (like 3x + 2y = 5 and 3x + 2y = 9) signal parallel lines with no solution, while equivalent multiples signal infinitely many solutions.",
    guided: {
      prompt:
        "Use substitution to find the exact ordered pair (x, y) that solves y = 2x - 1 and 3x + y = 14.",
      choices: ["(3, 5)", "(5, 3)", "(4, 7)"],
      correct: 0,
      hint: "Replace y in 3x + y = 14 with (2x - 1), solve for x, and then substitute x back into y = 2x - 1.",
    },
    practice: {
      prompt:
        "Use elimination to solve the linear system 2x + 3y = 19 and 2x - y = 7.",
      choices: ["(3, 5)", "(5, 3)", "(6, 2)"],
      correct: 1,
    },
    sort: {
      prompt:
        "Match each pair of simultaneous linear equations to its exact solution or inspection classification.",
      pairs: [
        ["y = 4x + 1 and y = 4x - 5", "No solution (parallel lines)"],
        ["x + y = 12 and x - y = 4", "(8, 4)"],
        ["3x - y = 6 and 6x - 2y = 12", "Infinitely many solutions"],
        ["y = -x + 9 and y = 2x", "(3, 6)"],
      ],
    },
    check: {
      prompt:
        "By inspecting the coefficients of 5x - 2y = 8 and 10x - 4y = 20 without graphing, how many solutions does the system have?",
      choices: [
        "Exactly one solution at (2, 1)",
        "Infinitely many solutions",
        "No solution",
      ],
      correct: 2,
    },
    reteach:
      "Match the method to the structure of the system. If either equation begins with y = or x =, substitution is fastest; if columns of x and y line up in standard form Ax + By = C, elimination avoids fractions. Remember to find BOTH coordinates—stopping after finding x leaves half the ordered pair missing—and always check whether scaling one equation produces the same left side as the other to catch parallel or coincident lines at a glance.",
    transfer: {
      setting: "In a robotics workshop",
      prompt:
        "Two motor-testing modes require currents a and b (in amps) satisfying 3a + 2b = 26 and a + 2b = 14. What ordered pair (a, b) satisfies both power constraints?",
      choices: ["(6, 4)", "(4, 6)", "(8, 1)"],
      correct: 0,
    },
    show: {
      prompt:
        "Solve the system 3x + 4y = 25 and 2x - y = 2 algebraically and report the ordered pair (x, y).",
      choices: ["(4, 3)", "(3, 4)", "(5, 8)"],
      correct: 1,
      rubric: {
        what: "solving simultaneous linear systems algebraically and recognizing special cases by inspection",
        notYet:
          "Solves for only one variable without finding its partner, or adds equations without eliminating either variable.",
        partly:
          "Executes substitution or elimination accurately on straightforward systems, yet slips on sign changes when subtracting equations or misses parallel-line inspection.",
        yes: "Selects and executes substitution, elimination, and inspection accurately to solve linear systems and identify no-solution and infinite-solution cases.",
      },
    },
  },

  "ccss.math.8.ee.c.8c": {
    materials:
      "two-variable modeling templates, context-to-equation translation cards, graph paper, and dry-erase boards",
    teach:
      "Real-world problems involving two unknown quantities and two separate constraints translate naturally into a system of two linear equations. Begin by defining each variable with clear units, write one equation for each condition—often a quantity equation and a total-value equation—solve the system algebraically, and check that the answer makes sense in the story. For example, if 30 tickets (adult tickets a at $12 and student tickets s at $7) collect $285, then a + s = 30 and 12a + 7s = 285; substituting s = 30 - a gives 5a + 210 = 285, yielding 15 adult and 15 student tickets.",
    guided: {
      prompt:
        "Two integers have a sum of 42 and a difference of 10, giving the system x + y = 42 and x - y = 10. What are the two integers?",
      choices: ["32 and 10", "24 and 18", "26 and 16"],
      correct: 2,
      hint: "Add the two equations together so +y and -y cancel, solve 2x = 52 for the larger integer, and then find y.",
    },
    practice: {
      prompt:
        "A community theater sold 80 tickets for $615 total, charging $6 for balcony seats and $9 for main-floor seats. How many main-floor tickets were sold?",
      choices: [
        "45 main-floor tickets",
        "35 main-floor tickets",
        "50 main-floor tickets",
      ],
      correct: 0,
    },
    sort: {
      prompt:
        "Match each two-condition word problem to the system of linear equations that models it accurately.",
      pairs: [
        [
          "24 coins of dimes (d) and quarters (q) worth $4.20",
          "d + q = 24 and 0.10d + 0.25q = 4.20",
        ],
        [
          "Rectangle perimeter 36 cm; length L is 4 cm more than width W",
          "2L + 2W = 36 and L = W + 4",
        ],
        [
          "Plan A: $20 + $3/GB; Plan B: $8 + $5/GB, equal cost C at g GB",
          "C = 20 + 3g and C = 8 + 5g",
        ],
        [
          "3 notebooks (n) and 2 pens (p) cost $13; 1 notebook and 2 pens cost $7",
          "3n + 2p = 13 and n + 2p = 7",
        ],
      ],
    },
    check: {
      prompt:
        "Streaming Plan A charges a $15 activation fee plus $8 per month, while Plan B charges no activation fee and $11 per month. After how many months do both plans cost the same total, and what is that cost?",
      choices: ["4 months at $44", "5 months at $55", "6 months at $63"],
      correct: 1,
    },
    reteach:
      "Read every word problem twice with two highlighters: highlight the first constraint in one color (such as total items or one service plan) and the second constraint in another color (such as total dollars or the competing plan). Label your variables clearly before writing equations—like m = main-floor tickets—so you report the specific quantity the question asks for at the end.",
    transfer: {
      setting: "At a science museum cafe",
      prompt:
        "Ordering 2 sandwiches and 3 smoothies costs $29, while ordering 2 sandwiches and 1 smoothie costs $19. What is the individual price of one sandwich and one smoothie?",
      choices: [
        "$6 per sandwich and $6 per smoothie",
        "$8 per sandwich and $4 per smoothie",
        "$7 per sandwich and $5 per smoothie",
      ],
      correct: 2,
    },
    show: {
      prompt:
        "A field-trip fleet uses 8-passenger small vans and 12-passenger large vans. Using 11 vans altogether carries exactly 108 students with every seat filled. How many large vans are used?",
      choices: ["5 large vans", "6 large vans", "7 large vans"],
      correct: 0,
      rubric: {
        what: "formulating and solving systems of two linear equations from real-world problems",
        notYet:
          "Writes only one equation for two unknowns or pairs item prices with mismatched variables.",
        partly:
          "Builds an accurate two-equation system from the scenario, yet makes an arithmetic slip during elimination or reports the wrong variable at the end.",
        yes: "Defines variables clearly, translates both conditions into a linear system, solves accurately, and interprets the answer in context.",
      },
    },
  },

  // =========================================================================
  // FUNCTIONS (5 skills)
  // =========================================================================

  "ccss.math.8.f.a.1.graph": {
    materials:
      "input-output mapping diagrams, coordinate plotting boards, vertical-line test strips, and ordered-pair sorting cards",
    teach:
      "A function is a rule that assigns to each input x exactly one output y, and the graph of a function is the set of all input-output ordered pairs (x, y) generated by that rule. Two different inputs may share the same output—for example, (-3, 9) and (3, 9) both sit on y = x², and every input still has only one output. By contrast, if a single input x pairs with two distinct outputs—such as (4, 2) and (4, -2), which stack directly on the same vertical line—the graph does NOT represent a function.",
    guided: {
      prompt:
        "A coordinate graph displays the four points (-2, 5), (0, 1), (3, 5), and (4, 7). Does this set of plotted pairs represent a function?",
      choices: [
        "No, because the output 5 appears twice",
        "Yes, because each input x pairs with exactly one output y",
        "No, because the points do not lie on a straight line",
      ],
      correct: 1,
      hint: "Scan the x-coordinates (-2, 0, 3, 4) to check whether any single input x is matched with two different y-values.",
    },
    practice: {
      prompt:
        "Which set of plotted ordered pairs does NOT define a function?",
      choices: [
        "{(-1, 4), (0, 4), (2, 4), (5, 4)}",
        "{(1, 2), (2, 5), (3, 10), (4, 17)}",
        "{(2, 3), (4, 7), (2, -1), (6, 9)}",
      ],
      correct: 2,
    },
    sort: {
      prompt:
        "Classify each graph or set of input-output pairs as either Function or Not a function.",
      pairs: [
        ["Plotted pairs {(1, 6), (2, 6), (3, 6)}", "Function"],
        ["Vertical line passing through (5, 1) and (5, 8)", "Not a function"],
        ["Graph of y = x² containing (-2, 4) and (2, 4)", "Function"],
        ["Circle passing through (0, 3) and (0, -3)", "Not a function"],
      ],
    },
    check: {
      prompt:
        "The point (6, -4) belongs to the graph of a function. Which conclusion must follow about its input-output pairs?",
      choices: [
        "Input 6 produces output -4, and no other point on the graph has x = 6",
        "Input -4 produces output 6, and no other point has y = -4",
        "Input 6 can also pair with output 4 on the same graph",
      ],
      correct: 0,
    },
    reteach:
      "Picture a function like a well-behaved vending machine: each button code is an input x, and the snack delivered is the output y. Two different buttons (say x = -2 and x = 2) are totally allowed to dispense the same snack (y = 4). What breaks the rule is pressing one button (say x = 2) and getting two different outputs (y = 3 and y = -1)—on a coordinate grid, those points stack vertically on the line x = 2.",
    transfer: {
      setting: "Reviewing a weather station log",
      prompt:
        "An automated sensor plots outdoor temperature T at each hour h of a 24-hour day as points (h, T). Why is every valid hourly temperature graph a function of time h?",
      choices: [
        "Because temperatures must climb steadily every hour without repeating",
        "Because each hour h has exactly one recorded temperature T",
        "Because each temperature T can occur at only one hour of the day",
      ],
      correct: 1,
    },
    show: {
      prompt:
        "A plotted relation consists of (-3, 2), (1, 5), (k, 8), and (4, -1). For which value of k does the graph break the definition of a function?",
      choices: ["k = 0", "k = 2", "k = 1"],
      correct: 2,
      rubric: {
        what: "defining a function as one output per input and interpreting its graph as input-output pairs",
        notYet:
          "Rejects a valid function whenever an output repeats, or assumes every nonlinear curve is not a function.",
        partly:
          "Applies the vertical-line test to drawn curves accurately, yet mixes up repeated inputs with repeated outputs in discrete ordered-pair lists.",
        yes: "Distinguishes functions from non-functions reliably across graphs and ordered pairs and explains each point as an input-output pair.",
      },
    },
  },

  "ccss.math.8.f.a.2": {
    materials:
      "four-representation function cards (equations, graphs, tables, descriptions), rate-and-intercept comparison mats, and dry-erase boards",
    teach:
      "Comparing two linear functions shown in different formats—algebraic equation, coordinate graph, table of values, or verbal description—becomes straightforward when you extract the same two numbers for each: its rate of change (slope m = Δy / Δx) and its initial value (y-intercept b, where x = 0). For example, Function A given by y = 4x + 12 has slope 4 and initial value 12, while Function B given by table (0, 15), (2, 22), (4, 29) has slope (22 - 15) / 2 = 3.5 and initial value 15. Comparing those pairs shows Function A grows faster while Function B starts higher.",
    guided: {
      prompt:
        "Function P follows y = -2.5x + 20, while Function Q is shown in a table with (0, 14), (2, 8), and (4, 2). Which function has the steeper rate of change (larger magnitude of slope)?",
      choices: [
        "Function Q, changing by -3 per unit versus -2.5",
        "Function P, changing by -2.5 per unit versus -3",
        "Both functions share the exact same rate of change",
      ],
      correct: 0,
      hint: "Compute Function Q's slope using (8 - 14) / (2 - 0) first, then compare the magnitudes |-3| and |-2.5|.",
    },
    practice: {
      prompt:
        "Function R begins at 18 and increases by 4 for every +1 step in x, while Function S's line passes through (2, 22) and (6, 42). How do their initial values (at x = 0) compare?",
      choices: [
        "Function S has a greater initial value by 4",
        "Function R has a greater initial value by 6",
        "Both functions have an initial value of 18",
      ],
      correct: 1,
    },
    sort: {
      prompt:
        "Match each cross-format pair of linear functions to the accurate comparison of their slopes and initial values.",
      pairs: [
        [
          "y = 3x + 5 vs. table (0, 9), (2, 15)",
          "Same rate of change (3), different initial values",
        ],
        [
          "y = 4x + 7 vs. line through (0, 7) and (3, 13)",
          "Same initial value (7), different rates of change",
        ],
        [
          "Starts at 10, drops 2 per unit vs. y = -2x + 10",
          "Identical rate of change and initial value",
        ],
        [
          "Table (1, 8), (3, 18) vs. y = 4x + 6",
          "Table has greater rate (5 vs. 4) and smaller initial value (3 vs. 6)",
        ],
      ],
    },
    check: {
      prompt:
        "Drone A's height in feet after t seconds is h = 120 - 6t, while Drone B's table lists (0, 105), (5, 70), and (10, 35). Which statement compares their descent rates and starting heights accurately?",
      choices: [
        "Drone A descends at a greater rate and starts higher",
        "Drone B descends at a greater rate and starts higher",
        "Drone B descends at a greater rate, while Drone A starts higher",
      ],
      correct: 2,
    },
    reteach:
      "Translate both functions onto a mini comparison table with two boxes: Slope (m) and Start at x = 0 (b). Watch out for tables whose x-values jump by 2, 3, or 5—always divide Δy by Δx rather than reading Δy alone. And if a table or graph skips x = 0, step backward using the slope until x = 0 so you compare true initial values.",
    transfer: {
      setting: "Comparing two savings accounts",
      prompt:
        "Account X's balance follows B = 25w + 80 after w weeks, whereas Account Y's linear graph runs through (0, 110) and (4, 190). After 10 weeks, which account holds more money and by how much?",
      choices: [
        "Account X holds $20 more than Account Y",
        "Account Y holds $30 more than Account X",
        "Account X holds $50 more than Account Y",
      ],
      correct: 0,
    },
    show: {
      prompt:
        "Gym Alpha charges a $40 sign-up fee plus $18 per month, while Gym Beta's cost table shows 2 months for $74 and 5 months for $137. Which gym has the lower monthly rate, and what are the two rates?",
      choices: [
        "Gym Beta at $18/month versus $21/month",
        "Gym Alpha at $18/month versus $21/month",
        "Gym Alpha at $20/month versus $21/month",
      ],
      correct: 1,
      rubric: {
        what: "comparing rates of change, initial values, and outputs of two functions shown in different representations",
        notYet:
          "Compares raw table jumps without dividing by Δx, or treats the first listed table row as the initial value even when x ≠ 0.",
        partly:
          "Extracts slope and intercept cleanly from equations and tables, yet misjudges steepness when comparing negative slopes.",
        yes: "Extracts and compares rates of change, initial values, and specific outputs accurately across equations, graphs, tables, and verbal descriptions.",
      },
    },
  },

  "ccss.math.8.f.a.3": {
    materials:
      "linear-versus-nonlinear equation cards, first-difference table strips, coordinate graphing grids, and dry-erase boards",
    teach:
      "A function is linear if and only if it can be written in the form y = mx + b (for constants m and b), producing a straight-line graph whose rate of change stays constant across equal input steps. Functions that bend into curves are nonlinear—common examples include squaring (A = s²), cubing (y = x³), dividing by the variable (y = 24 / x), or placing the variable in an exponent (y = 2^x). Testing three evenly spaced inputs immediately exposes curvature: if the consecutive changes in y are unequal, the graph cannot be a straight line.",
    guided: {
      prompt:
        "Examine the three algebraic rules below and identify which equation defines a nonlinear function.",
      choices: ["y = (3/4)x - 9", "y = 7", "y = 3x² + 1"],
      correct: 2,
      hint: "Check whether each rule fits y = mx + b with x raised only to the first power (remembering y = 0x + 7 is a straight horizontal line).",
    },
    practice: {
      prompt:
        "Table 1 lists (1, 4), (2, 7), (3, 10), (4, 13), while Table 2 lists (1, 2), (2, 5), (3, 10), (4, 17). Which table represents a linear function, and why?",
      choices: [
        "Table 1, because y increases by a constant 3 for each +1 step in x",
        "Table 2, because every y-value is larger than the previous one",
        "Both tables, because both outputs grow as x increases",
      ],
      correct: 0,
    },
    sort: {
      prompt:
        "Sort each function rule on the left as Linear or Nonlinear on the right.",
      pairs: [
        ["y = -5x + 12", "Linear"],
        ["A = s² (area of a square of side s)", "Nonlinear"],
        ["y = (x + 6) / 3", "Linear"],
        ["y = 24 / x (for x > 0)", "Nonlinear"],
      ],
    },
    check: {
      prompt:
        "The area function A(s) = s² contains the points (1, 1), (2, 4), and (3, 9). How do these three points show that A(s) is nonlinear?",
      choices: [
        "Because the graph starts at (1, 1) instead of (0, 0)",
        "Because the slope changes from 3 to 5 across equal input steps",
        "Because all three outputs are odd or even integers",
      ],
      correct: 1,
    },
    reteach:
      "Check both appearance and behavior before classifying a rule. An equation like 2x + 5y = 15 or y = (x + 6) / 3 may look unfamiliar at first, yet isolating y turns it cleanly into y = mx + b—still a straight line! In contrast, any rule with x², x³, √x, or x in a denominator makes the output jump by changing amounts over equal x-steps, forcing the plotted graph to curve.",
    transfer: {
      setting: "In a woodworking shop",
      prompt:
        "A frame maker compares the perimeter of a square window P = 4s with the glass area A = s² as side length s increases from 1 ft to 4 ft. How are the two functions classified?",
      choices: [
        "Both P = 4s and A = s² are linear functions",
        "P = 4s is nonlinear, while A = s² is linear",
        "P = 4s is linear, while A = s² is nonlinear",
      ],
      correct: 2,
    },
    show: {
      prompt:
        "Compare the equations 2x + 5y = 15 and y = x³ - 2 to identify which one is linear and write its y = mx + b form.",
      choices: [
        "2x + 5y = 15 is linear, rewriting as y = -0.4x + 3",
        "y = x³ - 2 is linear because it contains only one variable term",
        "Neither equation is linear because neither starts with y = mx + b",
      ],
      correct: 0,
      rubric: {
        what: "recognizing y = mx + b as a linear function and distinguishing linear from nonlinear functions",
        notYet:
          "Classifies any increasing table as linear or assumes equations not initially in y = mx + b form must be nonlinear.",
        partly:
          "Identifies straightforward y = mx + b and y = x² rules accurately, yet struggles to rewrite standard-form linear equations or justify nonlinearity with changing slopes.",
        yes: "Distinguishes linear from nonlinear functions across equations, tables, and geometric contexts, justifying classifications with constant versus changing rates of change.",
      },
    },
  },

  "ccss.math.8.f.b.4": {
    materials:
      "linear-modeling graphic organizers, two-point slope cards, contextual rate-and-start templates, and dry-erase boards",
    teach:
      "Constructing a linear function y = mx + b to model a real relationship requires two steps: compute the constant rate of change m = (y₂ - y₁) / (x₂ - x₁) from any two ordered pairs, then substitute one pair into y = mx + b to solve for the initial value b. Always translate both parameters back into the story's units: m tells how much y changes per 1 unit of x, and b tells the starting value of y when x = 0. For instance, a tank holding 540 L at 3 min and 465 L at 8 min drains at m = (465 - 540) / (8 - 3) = -15 L/min, and 540 = -15(3) + b yields b = 585 L, giving V = -15t + 585.",
    guided: {
      prompt:
        "A linear function passes through the ordered pairs (2, 13) and (6, 29). Compute its rate of change m and initial value b to write its equation.",
      choices: ["y = 4x + 13", "y = 4x + 5", "y = 5x + 4"],
      correct: 1,
      hint: "Find m = (29 - 13) / (6 - 2) first, then substitute x = 2 and y = 13 into y = mx + b to solve for b.",
    },
    practice: {
      prompt:
        "A tablet battery drains linearly, reading 76% after 2 hours of video streaming and 40% after 5 hours. Write the function for battery percent B after h hours and state the initial charge.",
      choices: [
        "B = -12h + 76, initial charge 76%",
        "B = 12h + 100, initial charge 100%",
        "B = -12h + 100, initial charge 100%",
      ],
      correct: 2,
    },
    sort: {
      prompt:
        "Match each linear data set or verbal description to the exact function equation that models it.",
      pairs: [
        ["Passes through (0, 12) and (4, 32)", "y = 5x + 12"],
        ["Passes through (3, 11) and (7, 3)", "y = -2x + 17"],
        ["$35 deposit plus $14 per hour worked", "y = 14x + 35"],
        ["Table with (-2, 1) and (4, 10)", "y = 1.5x + 4"],
      ],
    },
    check: {
      prompt:
        "A plumber's invoice C (in dollars) for h hours of work follows C = 65h + 45. What do the numbers 65 and 45 represent in context?",
      choices: [
        "$65 per hour of labor and a $45 flat service-call fee",
        "$45 per hour of labor and a $65 flat service-call fee",
        "$65 minimum bill and $45 total discount",
      ],
      correct: 0,
    },
    reteach:
      "Avoid grabbing the first y-value you see as b—the initial value b ONLY occurs when x = 0. Find the slope m = (y₂ - y₁) / (x₂ - x₁) first, substitute one point to solve for b, and then plug the SECOND point into your finished rule as a built-in verification. If the second point checks out, your model is rock solid.",
    transfer: {
      setting: "In a school greenhouse",
      prompt:
        "A bamboo shoot grows at a constant daily rate, measuring 14 cm tall on Day 3 and 38 cm tall on Day 9. Which linear function models its height H (in cm) on Day d?",
      choices: ["H = 4d + 14", "H = 4d + 2", "H = 6d - 4"],
      correct: 1,
    },
    show: {
      prompt:
        "A hot-air balloon descends at a steady rate, passing 620 meters at 4 minutes and 380 meters at 10 minutes. Write the altitude function A(t) and interpret its initial value.",
      choices: [
        "A(t) = -40t + 620; balloon started at 620 meters",
        "A(t) = -60t + 860; balloon started at 860 meters",
        "A(t) = -40t + 780; balloon started at 780 meters",
      ],
      correct: 2,
      rubric: {
        what: "constructing linear function models and interpreting rate of change and initial value in context",
        notYet:
          "Uses a nonzero input's output directly as b, or reverses the meaning of rate of change and starting amount.",
        partly:
          "Computes the rate of change accurately from two points, yet slips on sign when solving backward for the initial value b.",
        yes: "Determines both rate of change and initial value accurately from pairs, tables, graphs, or descriptions and interprets both in context.",
      },
    },
  },

  "ccss.math.8.f.b.5": {
    materials:
      "qualitative graph storyboards, unlabeled axis sketch cards, container-filling diagrams, and dry-erase boards",
    teach:
      "Qualitative graphs tell the story of how two quantities relate without needing exact numbers on every tick mark. Moving strictly left to right along the horizontal axis, a rising graph shows an increasing function, a falling graph shows a decreasing function, and a horizontal segment shows a constant output. Straight segments signal linear behavior with a steady rate of change, whereas curves signal nonlinear behavior where the rate speeds up or slows down—like hot tea cooling sharply at first and then leveling off toward room temperature.",
    guided: {
      prompt:
        "On a distance-from-home versus time graph, the segment from 10 minutes to 20 minutes is completely horizontal at 3 miles. What does that section show about the traveler?",
      choices: [
        "The traveler remained stationary 3 miles from home for 10 minutes",
        "The traveler walked at a steady rate of 3 miles per minute",
        "The traveler returned steadily toward home during those 10 minutes",
      ],
      correct: 0,
      hint: "Check the vertical axis (distance from home): if distance stays fixed at 3 miles while time passes, has the traveler moved?",
    },
    practice: {
      prompt:
        "A cyclist climbs a hill at a steady pace for 15 minutes, coasts downhill at a steeper steady pace for 5 minutes, and rides along a flat ridge for 10 minutes. Which elevation-versus-time sketch fits?",
      choices: [
        "A smooth upward curve, a horizontal plateau, and a gradual downward curve",
        "A rising straight segment, a steeper falling straight segment, and a horizontal segment",
        "A horizontal segment, a rising straight segment, and a vertical drop",
      ],
      correct: 1,
    },
    sort: {
      prompt:
        "Match each qualitative graph shape (read left to right) to the functional behavior it represents.",
      pairs: [
        [
          "Straight segment sloping upward",
          "Increasing linearly at a constant rate",
        ],
        [
          "Curve rising slowly at first, then rising much steeper",
          "Increasing nonlinearly at an accelerating rate",
        ],
        [
          "Horizontal segment above the x-axis",
          "Constant nonzero output (zero rate of change)",
        ],
        [
          "Curve falling sharply at first, then leveling off",
          "Decreasing nonlinearly at a slowing rate",
        ],
      ],
    },
    check: {
      prompt:
        "Water pours at a constant volume per second into a wide-bottomed flask that tapers to a narrow neck. How does the water-height versus time graph look as the flask fills?",
      choices: [
        "A straight line rising at one constant slope from start to finish",
        "A curve rising steeply at first and then flattening near the top",
        "A curve rising gradually at first and then bending steeper as the neck narrows",
      ],
      correct: 2,
    },
    reteach:
      "Read both axis titles before narrating a graph—a horizontal line on a distance-from-home graph means standing still, whereas a horizontal line on a speed-versus-time graph means moving at constant speed! Break complex graphs into intervals at every corner or turning point, describing each interval with two words: direction (increasing, decreasing, or constant) and shape (linear or nonlinear).",
    transfer: {
      setting: "In a physics motion lab",
      prompt:
        "A model rocket launches straight upward, slows under gravity to reach its peak height at 3 seconds, and accelerates downward until landing at 6 seconds. Which height-versus-time sketch matches its flight?",
      choices: [
        "A smooth arch rising more slowly to a peak at 3 seconds, then curving downward to 0 at 6 seconds",
        "Two straight segments forming a sharp V-shape with its lowest point at 3 seconds",
        "A straight line rising continuously from 0 to 6 seconds",
      ],
      correct: 0,
    },
    show: {
      prompt:
        "A baking sheet removed from a 350°F oven cools sharply during the first 10 minutes, cools more slowly over the next 20 minutes, and levels off near 72°F. Which qualitative description matches its temperature-versus-time graph?",
      choices: [
        "Decreasing linearly at a constant rate until reaching 0°F",
        "Decreasing nonlinearly with a flattening slope that levels off near 72°F",
        "Increasing nonlinearly for 10 minutes before becoming constant at 350°F",
      ],
      correct: 1,
      rubric: {
        what: "describing increasing, decreasing, linear, and nonlinear intervals from graphs and sketching graphs from verbal stories",
        notYet:
          "Interprets a graph as a literal picture of a path (such as treating a height-time arch as a hill) or confuses horizontal segments with zero output.",
        partly:
          "Identifies rising, falling, and constant intervals accurately, yet overlooks whether a changing rate produces a curve rather than a straight segment.",
        yes: "Narrates increasing, decreasing, constant, linear, and nonlinear intervals accurately and matches qualitative sketches to real-world situations.",
      },
    },
  },

  // =========================================================================
  // GEOMETRY (9 skills)
  // =========================================================================

  "ccss.math.8.g.a.1": {
    materials:
      "patty-paper tracing sheets, geometric polygon cutouts, protractors, parallel-line grids, and dry-erase boards",
    teach:
      "Translations (slides), reflections (flips), and rotations (turns) are rigid motions: they reposition a figure without stretching, shrinking, or distorting its shape. Tracing a figure onto patty paper and applying any slide, flip, or turn verifies three fundamental invariants: (1) segments map to segments of identical length, (2) angles map to angles of identical degree measure, and (3) parallel lines map to parallel lines. Position on the plane changes—and reflections reverse clockwise versus counterclockwise orientation—yet all measurements stay intact.",
    guided: {
      prompt:
        "Trapezoid ABCD has parallel bases AB = 9 cm and DC = 15 cm with ∠A = 112°. After reflecting ABCD across a vertical line to form A'B'C'D', what holds true for A'B', D'C', and ∠A'?",
      choices: [
        "A'B' = 9 cm, but A'B' and D'C' are no longer parallel",
        "A'B' = 15 cm and ∠A' = 68° after flipping",
        "A'B' = 9 cm, A'B' is parallel to D'C', and ∠A' = 112°",
      ],
      correct: 2,
      hint: "Recall that a reflection is a rigid motion, keeping every segment length, angle measure, and parallel relationship unchanged.",
    },
    practice: {
      prompt:
        "Segment PQ measures 7.5 units and meets segment QR at a 48° angle. After rotating the figure 90° counterclockwise about the origin to form P'Q'R', what are the length of P'Q' and the measure of ∠P'Q'R'?",
      choices: [
        "P'Q' = 7.5 units and ∠P'Q'R' = 48°",
        "P'Q' = 7.5 units and ∠P'Q'R' = 138°",
        "P'Q' = 15 units and ∠P'Q'R' = 48°",
      ],
      correct: 0,
    },
    sort: {
      prompt:
        "Sort each geometric property by whether rigid motions always preserve it or can change it.",
      pairs: [
        ["Length of a line segment", "Always preserved by rigid motions"],
        [
          "Degree measure of an interior angle",
          "Always preserved by rigid motions",
        ],
        [
          "Parallelism of two opposite sides",
          "Always preserved by rigid motions",
        ],
        [
          "Coordinates of the figure's vertices",
          "Can change under rigid motions",
        ],
      ],
    },
    check: {
      prompt:
        "Parallel lines m and n sit 6 units apart. After translating both lines 4 units right and 5 units down, how are their images m' and n' related?",
      choices: [
        "They intersect at (4, -5)",
        "They remain parallel and 6 units apart",
        "They remain parallel but sit 10 units apart",
      ],
      correct: 1,
    },
    reteach:
      "Picture cutting a polygon out of rigid cardboard and moving it across a desk: sliding it (translation), turning it around a thumbtack (rotation), or flipping it over (reflection) cannot stretch an edge, warp a corner angle, or bend two parallel rails into crossing lines. Whenever a question asks for an image's length or angle measure after a rigid motion, match corresponding letters (like A to A') and carry the original measurement straight over.",
    transfer: {
      setting: "In a graphic design studio",
      prompt:
        "A designer translates a right-triangular logo 12 mm right and rotates it 180° for a repeating banner. If the original logo has sides 5 cm, 12 cm, and 13 cm with a 90° corner, what are the side lengths and corner angle of the image?",
      choices: [
        "Sides 10 cm, 24 cm, 26 cm with a 90° corner",
        "Sides 5 cm, 12 cm, 13 cm with a 180° corner",
        "Sides 5 cm, 12 cm, 13 cm with a 90° corner",
      ],
      correct: 2,
    },
    show: {
      prompt:
        "Parallelogram JKLM has JK parallel to ML, JK = 11 units, and ∠K = 74°. It undergoes a translation followed by a reflection across the x-axis to produce J'K'L'M'. Which conclusion is guaranteed?",
      choices: [
        "J'K' is parallel to M'L', J'K' = 11 units, and ∠K' = 74°",
        "J'K' = 11 units, while ∠K' reverses to 106° after reflection",
        "J'K' is perpendicular to M'L' because of the x-axis reflection",
      ],
      correct: 0,
      rubric: {
        what: "verifying that rotations, reflections, and translations preserve segment lengths, angle measures, and parallel lines",
        notYet:
          "Adds rotation degrees to an interior angle measure or expects reflections to alter side lengths or parallelism.",
        partly:
          "Recognizes preserved side lengths under rigid motions, yet hesitates on whether parallel lines or angle measures survive reflections and turns.",
        yes: "Verifies accurately that translations, reflections, and rotations preserve segment lengths, angle measures, and parallel lines.",
      },
    },
  },

  "ccss.math.8.g.a.2": {
    materials:
      "four-quadrant coordinate grids, transparent tracing overlays, transformation-sequence strips, and dry-erase boards",
    teach:
      "Two flat figures are congruent (≅) if and only if a sequence of rigid motions—translations, reflections, and rotations—carries the first figure exactly onto the second. Proving congruence requires naming each rigid motion completely (shift vector, line of reflection, or rotation center, angle, and direction) and verifying that every vertex lands on its corresponding image vertex. For example, △ABC with A(1, 2), B(4, 2), C(1, 5) maps onto A'(-1, 6), B'(-4, 6), C'(-1, 9) by reflecting across the y-axis to (-1, 2), (-4, 2), (-1, 5) and then translating 4 units up.",
    guided: {
      prompt:
        "Triangle PQR has vertices P(2, 1), Q(5, 1), R(2, 4), and triangle P'Q'R' has vertices P'(-2, -3), Q'(-5, -3), R'(-2, 0). Which rigid-motion sequence proves △PQR ≅ △P'Q'R'?",
      choices: [
        "Reflect across the x-axis, then translate 4 units left",
        "Reflect across the y-axis, then translate 4 units down",
        "Rotate 90° counterclockwise about the origin, then translate 2 units down",
      ],
      correct: 1,
      hint: "Notice each x-coordinate negates (2 → -2, 5 → -5) while each y-coordinate drops by 4 (1 → -3, 4 → 0).",
    },
    practice: {
      prompt:
        "Rectangle ABCD with vertices A(1, 1), B(4, 1), C(4, 3), D(1, 3) is congruent to A'(2, 1), B'(2, 4), C'(0, 4), D'(0, 1). Which sequence of rigid motions maps ABCD onto A'B'C'D'?",
      choices: [
        "Translate 1 unit right, then reflect across the y-axis",
        "Reflect across the x-axis, then translate 3 units right",
        "Rotate 90° counterclockwise about the origin, then translate 3 units right",
      ],
      correct: 2,
    },
    sort: {
      prompt:
        "Match each vertex mapping on the left to the rigid-motion sequence that carries the pre-image onto the image.",
      pairs: [
        [
          "(2, 3) → (7, 1) and (5, 3) → (10, 1)",
          "Translate 5 units right and 2 units down",
        ],
        ["(1, 4) → (1, -4) and (3, 2) → (3, -2)", "Reflect across the x-axis"],
        [
          "(3, 1) → (-3, -1) and (5, 2) → (-5, -2)",
          "Rotate 180° about the origin",
        ],
        [
          "(2, 1) → (-2, 4) and (4, 1) → (-4, 4)",
          "Reflect across the y-axis, then translate 3 units up",
        ],
      ],
    },
    check: {
      prompt:
        "Triangle DEF has side lengths 6, 8, and 10, while triangle XYZ has side lengths 3, 4, and 5. Can any sequence of translations, reflections, and rotations prove △DEF ≅ △XYZ?",
      choices: [
        "No, because rigid motions preserve side lengths and cannot shrink 6, 8, 10 to 3, 4, 5",
        "Yes, by rotating 180° and translating to align corresponding vertices",
        "Yes, because both triangles have the same three angle measures",
      ],
      correct: 0,
    },
    reteach:
      "When building a congruence path between two figures, check orientation first: trace A → B → C on both figures. If one runs clockwise and the other runs counterclockwise, you need a reflection; if both spin the same direction, use a rotation and/or translation. Always verify your sequence on EVERY vertex—landing just one vertex is not enough if the figure faces the wrong way.",
    transfer: {
      setting: "Designing a tiled mosaic",
      prompt:
        "A right-triangular mosaic tile occupies vertices (0, 0), (3, 0), and (3, 2), and an identical partner tile sits at (0, 5), (-3, 5), and (-3, 3). Which sequence carries the first tile onto the second?",
      choices: [
        "Reflect across the y-axis, then translate 5 units up",
        "Rotate 180° about the origin, then translate 5 units up",
        "Translate 3 units left, then translate 5 units up",
      ],
      correct: 1,
    },
    show: {
      prompt:
        "Which sequence of rigid motions maps △KLM with K(-4, 2), L(-1, 2), M(-1, 6) onto △K'L'M' with K'(4, -3), L'(1, -3), M'(1, -7)?",
      choices: [
        "Reflect across the y-axis, then translate 5 units down",
        "Translate 8 units right, then reflect across the x-axis",
        "Rotate 180° about the origin, then translate 1 unit down",
      ],
      correct: 2,
      rubric: {
        what: "exhibiting sequences of rigid motions to prove congruence between two-dimensional figures",
        notYet:
          "Names only one motion when two are needed, or chooses a motion that aligns one vertex while misplacing the rest of the figure.",
        partly:
          "Identifies the right types of motions, yet leaves out specific reflection lines, rotation angles, or shift distances.",
        yes: "Specifies complete sequences of translations, reflections, and rotations and verifies that all corresponding vertices align to prove congruence.",
      },
    },
  },

  "ccss.math.8.g.a.3": {
    materials:
      "coordinate-rule reference cards, four-quadrant graphing boards, dilation ray-tracing rulers, and dry-erase boards",
    teach:
      "Coordinate rules express every Grade 8 transformation as a clean algebraic formula on (x, y). Translating a units horizontally and b units vertically maps (x, y) → (x + a, y + b). Reflecting across the x-axis negates y, giving (x, -y), whereas reflecting across the y-axis negates x, giving (-x, y). Rotating about the origin maps (x, y) → (-y, x) for 90° counterclockwise, (y, -x) for 90° clockwise, and (-x, -y) for 180°. Dilating from the origin with scale factor k > 0 multiplies both coordinates: (x, y) → (kx, ky).",
    guided: {
      prompt:
        "Apply a dilation centered at the origin with scale factor k = 1.5 to vertex A(-4, 6). What are the coordinates of image A'?",
      choices: ["(-6, 9)", "(-2.5, 7.5)", "(-6, 4)"],
      correct: 0,
      hint: "Multiply BOTH coordinates -4 and 6 by the scale factor 1.5 rather than adding 1.5.",
    },
    practice: {
      prompt:
        "Vertex B(5, -2) is rotated 90° counterclockwise about the origin. What are the coordinates of B'?",
      choices: ["(-5, 2)", "(2, 5)", "(-2, -5)"],
      correct: 1,
    },
    sort: {
      prompt:
        "Match each coordinate rule on the left to the geometric transformation it performs on the right.",
      pairs: [
        ["(x, y) → (x - 4, y + 7)", "Translation 4 units left and 7 units up"],
        ["(x, y) → (-x, y)", "Reflection across the y-axis"],
        ["(x, y) → (y, -x)", "Rotation 90° clockwise about the origin"],
        [
          "(x, y) → (0.5x, 0.5y)",
          "Dilation about the origin with scale factor 1/2",
        ],
      ],
    },
    check: {
      prompt:
        "Point C(-3, 8) is reflected across the x-axis and then translated 5 units right and 2 units up. What are the final coordinates of C''?",
      choices: ["(8, 10)", "(2, 10)", "(2, -6)"],
      correct: 2,
    },
    reteach:
      "Never guess a rotation or reflection sign rule from memory alone—test it on the sample point (3, 1) in Quadrant I! Turning (3, 1) a quarter-turn counterclockwise moves it into Quadrant II at (-1, 3), confirming (x, y) → (-y, x); flipping across the x-axis drops it into Quadrant IV at (3, -1), confirming (x, y) → (x, -y). And for origin-centered dilations, always multiply both coordinates by k.",
    transfer: {
      setting: "In a 2D game engine",
      prompt:
        "A spacecraft sprite has nose vertex (6, -9). The engine shrinks the sprite using an origin-centered dilation of scale factor 1/3, then shifts it with (x, y) → (x + 4, y - 1). Where is the nose vertex now?",
      choices: ["(6, -4)", "(2, -4)", "(10, -10)"],
      correct: 0,
    },
    show: {
      prompt:
        "Triangle RST has vertices R(2, -4), S(6, -4), and T(2, 2). After an origin-centered dilation with scale factor k = 2.5 followed by a reflection across the y-axis, what are the coordinates of T''?",
      choices: ["(5, -5)", "(-5, 5)", "(-4.5, 4.5)"],
      correct: 1,
      rubric: {
        what: "describing the effects of dilations, translations, rotations, and reflections using coordinates",
        notYet:
          "Adds the scale factor during a dilation, or negates the opposite coordinate during an x-axis or y-axis reflection.",
        partly:
          "Applies single-step translation, reflection, and dilation coordinate rules accurately, yet mixes up signs on 90° rotations or multi-step compositions.",
        yes: "Applies coordinate rules for dilations, translations, reflections, and rotations accurately in single and multi-step sequences.",
      },
    },
  },

  "ccss.math.8.g.a.4": {
    materials:
      "scale-factor ratio cards, coordinate grids, similar-polygon cutouts, and transformation-sequence workmats",
    teach:
      "Two flat figures are similar (~) if and only if one can be mapped onto the other by a sequence of rigid motions (translations, reflections, rotations) combined with a dilation. Because rigid motions keep side lengths and angles unchanged while a dilation preserves every angle and scales every side length by one constant factor k, similar figures always have congruent corresponding angles and proportional corresponding sides. For example, a 3 × 5 rectangle and a rotated 9 × 15 rectangle are similar through an origin dilation of scale factor k = 3 and a 90° rotation.",
    guided: {
      prompt:
        "Triangle ABC has vertices A(0, 0), B(4, 0), C(0, 2), and triangle A'B'C' has vertices A'(0, 0), B'(-12, 0), C'(0, 6). Which sequence proves △ABC ~ △A'B'C'?",
      choices: [
        "Translate 12 units left, then dilate by scale factor 2",
        "Rotate 180° about the origin, then dilate by scale factor 3",
        "Dilate about the origin by scale factor 3, then reflect across the y-axis",
      ],
      correct: 2,
      hint: "Find the side-length multiplier from B(4, 0) to B'(-12, 0) and C(0, 2) to C'(0, 6), then check which axis flip moves Quadrant I to Quadrant II.",
    },
    practice: {
      prompt:
        "Rectangle M measures 4 cm by 6 cm, and Rectangle N measures 10 cm by 14 cm. Are Rectangles M and N similar?",
      choices: [
        "No, because 10/4 = 2.5 does not equal 14/6 = 7/3, so no single dilation links them",
        "Yes, because adding 6 cm to both dimensions transforms 4 × 6 into 10 × 14",
        "Yes, because both rectangles have four 90° angles",
      ],
      correct: 0,
    },
    sort: {
      prompt:
        "Match each pair of two-dimensional figures to its similarity classification and reason.",
      pairs: [
        [
          "3-4-5 right triangle and 7.5-10-12.5 right triangle",
          "Similar (scale factor 2.5)",
        ],
        ["Square of side 5 and square of side 12", "Similar (scale factor 2.4)"],
        [
          "6 × 8 rectangle and 9 × 14 rectangle",
          "Not similar (unequal side ratios)",
        ],
        [
          "Triangle with angles 40°, 60°, 80° and triangle with 40°, 50°, 90°",
          "Not similar (angles differ)",
        ],
      ],
    },
    check: {
      prompt:
        "Polygon P undergoes an origin dilation of scale factor 1/2 followed by a translation 6 units right to form Polygon P'. If an original side is 14 units and an original angle is 65°, what are the matching side and angle in P'?",
      choices: [
        "Side 7 units and angle 32.5°",
        "Side 7 units and angle 65°",
        "Side 20 units and angle 65°",
      ],
      correct: 1,
    },
    reteach:
      "Remember two essential distinctions for similarity. First, dilations MULTIPLY every side by the same scale factor k, whereas adding the same constant to length and width (like turning 4 × 6 into 10 × 14 by adding 6) distorts the shape and never produces similarity. Second, dilations NEVER multiply angle measures—an image triangle zoomed by factor 3 still has angles summing to 180°, identical to the original angles.",
    transfer: {
      setting: "In a photo-printing studio",
      prompt:
        "A designer enlarges an 8 in wide by 6 in tall landscape photo using a dilation of scale factor 1.5 and rotates it 90° to hang vertically. What frame dimensions fit the similar vertical print exactly?",
      choices: [
        "7.5 in wide by 9.5 in tall",
        "12 in wide by 12 in tall",
        "9 in wide by 12 in tall",
      ],
      correct: 2,
    },
    show: {
      prompt:
        "Triangle DEF has vertices D(2, 2), E(6, 2), F(2, 4), and similar triangle D'E'F' has vertices D'(1, -2), E'(3, -2), F'(1, -1). Which transformation sequence maps △DEF onto △D'E'F'?",
      choices: [
        "Dilate about the origin by scale factor 1/2, then translate 3 units down",
        "Translate 3 units down, then dilate about the origin by scale factor 1/2",
        "Dilate about the origin by scale factor 2, then reflect across the x-axis",
      ],
      correct: 0,
      rubric: {
        what: "exhibiting sequences of dilations and rigid motions to establish similarity between two-dimensional figures",
        notYet:
          "Uses additive changes instead of multiplicative scale factors, or scales angle measures along with side lengths.",
        partly:
          "Identifies the correct scale factor between similar figures, yet reverses transformation order when combining a dilation with a translation.",
        yes: "Determines exact scale factors and sequences of dilations and rigid motions to prove or disprove similarity reliably.",
      },
    },
  },

  "ccss.math.8.g.a.5": {
    materials:
      "parallel-line transversal diagrams, triangle tear-off angle strips, angle-relationship proof cards, and dry-erase boards",
    teach:
      "Informal geometric arguments explain why angle theorems hold universally without measuring every figure. Drawing a line through one vertex of a triangle parallel to its opposite base forms two alternate interior angles matching the base angles; alongside the top angle, all three fill a straight line, proving every triangle's interior angles sum to 180°. Because an exterior angle forms a linear pair (180°) with its adjacent interior angle, it always equals the sum of the two remote interior angles. Likewise, if two triangles share two pairs of congruent angles, their third angles are forced equal, establishing Angle-Angle (AA) similarity.",
    guided: {
      prompt:
        "In △ABC, the two remote interior angles are ∠A = 47° and ∠B = 68°. Apply the Exterior Angle Theorem to find the exterior angle at vertex C.",
      choices: ["65°", "115°", "133°"],
      correct: 1,
      hint: "Add the two remote interior angles ∠A and ∠B directly (or find interior ∠C = 180° - 115° and subtract from 180°).",
    },
    practice: {
      prompt:
        "Parallel lines p and q are cut by transversal t, forming alternate interior angles of (3x + 14)° and (5x - 18)°. What is the degree measure of each angle?",
      choices: ["16°", "48°", "62°"],
      correct: 2,
    },
    sort: {
      prompt:
        "Match each geometric setup on the left to the angle theorem or similarity criterion it establishes on the right.",
      pairs: [
        [
          "Line through a triangle's top vertex parallel to the base forms a 180° straight angle",
          "Triangle interior angle sum is 180°",
        ],
        [
          "Exterior angle at vertex C equals ∠A + ∠B",
          "Exterior Angle Theorem",
        ],
        [
          "Transversal cuts parallel rails forming equal Z-shaped interior angles",
          "Alternate interior angles are congruent",
        ],
        [
          "△PQR has angles 35° and 80°; △STU has angles 80° and 65°",
          "Triangles are similar by AA criterion",
        ],
      ],
    },
    check: {
      prompt:
        "Triangle JKL has angles 52° and 74°, while triangle MNP has angles 52° and 54°. Are △JKL and △MNP similar, and why?",
      choices: [
        "Yes, by AA similarity, because JKL's third angle is 54°, giving two matching angle pairs",
        "No, because 74° does not equal 54° in the given measures",
        "Only if their side lengths are also proven equal",
      ],
      correct: 0,
    },
    reteach:
      "When a transversal crosses two parallel lines, every one of the eight angles is either the acute angle or its supplement (180° minus the acute angle)—alternate interior and corresponding angles are equal, while same-side interior angles sum to 180°. When testing two triangles for AA similarity, never stop just because the two listed angles look different: compute the hidden third angle using 180° first so you can compare all three pairs.",
    transfer: {
      setting: "Inspecting a bridge truss",
      prompt:
        "Two parallel horizontal steel beams are connected by a diagonal brace that meets the top beam at an interior 58° angle. What is the same-side interior angle where the brace meets the bottom beam?",
      choices: ["58°", "122°", "148°"],
      correct: 1,
    },
    show: {
      prompt:
        "An exterior angle of a triangle measures 128°, and one of its remote interior angles measures 49°. Find the measures of the remaining two interior angles of the triangle.",
      choices: ["52° and 81°", "49° and 79°", "52° and 79°"],
      correct: 2,
      rubric: {
        what: "using informal angle arguments for triangle sum, exterior angles, parallel lines cut by a transversal, and AA similarity",
        notYet:
          "Sets supplementary angles equal or reports the algebra value x instead of substituting back for the angle measure.",
        partly:
          "Applies 180° triangle sum and alternate interior congruence accurately, yet overlooks finding the third angle before checking AA similarity.",
        yes: "Constructs sound angle arguments across triangle sums, exterior angles, parallel-line transversals, and AA similarity to solve geometric problems.",
      },
    },
  },

  "ccss.math.8.g.b.6": {
    materials:
      "four-triangle square-dissection puzzle kits, grid-square cutouts, converse verification cards, and dry-erase boards",
    teach:
      "An area dissection proof explains why a² + b² = c² holds for EVERY right triangle. Arrange four identical right triangles (legs a and b, hypotenuse c) inside a square of side (a + b) in two ways: Arrangement 1 places the triangles in the four corners leaving a tilted inner square of area c², while Arrangement 2 pairs the same four triangles into two a × b rectangles leaving two squares of areas a² and b². Removing four congruent triangles from equal (a + b)² squares proves a² + b² = c². Its converse works in reverse: if a triangle's sides satisfy a² + b² = c², constructing a right triangle with legs a and b yields hypotenuse √(a² + b²) = c, forcing both triangles to be congruent and proving the original triangle has a 90° angle.",
    guided: {
      prompt:
        "In the (a + b) × (a + b) square-dissection proof, both outer squares have identical area and each holds four congruent right triangles of total area 2ab. What step completes the proof that a² + b² = c²?",
      choices: [
        "Subtract the four triangles' combined area from both equal large squares so the remaining areas match",
        "Measure the angles of one specific 3-4-5 triangle with a protractor",
        "Divide both sides of the large square by 4 to compare perimeters",
      ],
      correct: 0,
      hint: "Compare what remains uncovered in Arrangement 1 (area c²) and Arrangement 2 (areas a² + b²) once the four identical triangles are removed.",
    },
    practice: {
      prompt:
        "To prove the converse of the Pythagorean Theorem for a triangle with sides a, b, c satisfying a² + b² = c², you construct a helper right triangle with legs a and b. Why does that establish the original triangle is a right triangle?",
      choices: [
        "Because every triangle with integer sides has a 90° angle",
        "Because the helper triangle's hypotenuse equals c, making both triangles congruent with a 90° angle",
        "Because the helper triangle has half the perimeter of the original triangle",
      ],
      correct: 1,
    },
    sort: {
      prompt:
        "Match each triangle side-length triple to what the converse of the Pythagorean Theorem proves about it.",
      pairs: [
        ["Sides 9, 12, 15", "Right triangle (81 + 144 = 225)"],
        ["Sides 8, 15, 17", "Right triangle (64 + 225 = 289)"],
        ["Sides 7, 10, 13", "Not a right triangle (49 + 100 ≠ 169)"],
        ["Sides 5, 12, 14", "Not a right triangle (25 + 144 ≠ 196)"],
      ],
    },
    check: {
      prompt:
        "In the algebraic area proof, equating the outer square (a + b)² to the inner c² square plus four triangles of area (1/2)ab produces a² + 2ab + b² = c² + 2ab. Which final step proves the theorem?",
      choices: [
        "Divide every term by 2ab",
        "Add c² to both sides",
        "Subtract 2ab from both sides",
      ],
      correct: 2,
    },
    reteach:
      "Keep the logical arrow straight: the Pythagorean Theorem starts FROM a 90° right angle and proves a² + b² = c²; the converse starts FROM the numerical test a² + b² = c² (with c always the longest side) and proves the angle opposite side c is 90°. In the dissection proof, check why the tilted inner shape truly has 90° corners: along each straight edge of the outer square, the two acute angles of the right triangles add to 90°, leaving 180° - 90° = 90° for the inner corner.",
    transfer: {
      setting: "Framing a theater stage",
      prompt:
        "Stage carpenters check whether a corner frame is square by marking 6 feet along one beam and 8 feet along the adjoining beam. Which diagonal brace length between those marks proves a 90° corner by the converse?",
      choices: ["10 feet", "12 feet", "14 feet"],
      correct: 0,
    },
    show: {
      prompt:
        "A triangular bracket has side lengths 10 cm, 24 cm, and 26 cm. Use the converse of the Pythagorean Theorem to determine whether it is a right triangle and locate the 90° angle if one exists.",
      choices: [
        "Not a right triangle because 10 + 24 does not equal 26",
        "Right triangle with the 90° angle opposite the 26 cm side",
        "Right triangle with the 90° angle opposite the 10 cm side",
      ],
      correct: 1,
      rubric: {
        what: "explaining proofs of the Pythagorean Theorem and its converse and testing triangles with the converse",
        notYet:
          "Adds side lengths directly (a + b = c) instead of squaring them, or treats one numerical example as a general proof.",
        partly:
          "Uses a² + b² = c² accurately to test triples with the converse, yet omits key steps explaining the equal-area rearrangement or congruence step.",
        yes: "Explains the area-dissection proof of the Pythagorean Theorem and the helper-triangle proof of its converse, applying the converse accurately.",
      },
    },
  },

  "ccss.math.8.g.b.7": {
    materials:
      "2D and 3D right-triangle slicing models, clear rectangular prism boxes, scientific calculators, and dry-erase boards",
    teach:
      "Applying the Pythagorean Theorem a² + b² = c² solves for any unknown side of a right triangle once you identify the hypotenuse c—always the longest side directly opposite the 90° angle. Add squares when solving for c, and subtract the known leg's square from c² when solving for a missing leg. In three-dimensional solids such as rectangular prisms, cones, or pyramids, locate a hidden 2D right triangle: for a box of dimensions l × w × h, first find the base diagonal d_base² = l² + w², then combine vertically with height h to get the interior 3D diagonal d_space = √(l² + w² + h²).",
    guided: {
      prompt:
        "A 17-foot ladder rests against a vertical wall with its bottom 8 feet out from the base of the wall. How many feet up the wall does the top of the ladder reach?",
      choices: ["9 feet", "19 feet", "15 feet"],
      correct: 2,
      hint: "The 17-foot ladder is the hypotenuse c, so solve h² + 8² = 17² by subtracting 64 from 289 before taking the square root.",
    },
    practice: {
      prompt:
        "A rectangular shipping crate measures 6 inches long, 8 inches wide, and 24 inches tall. What is the length of the longest straight metal rod that fits diagonally inside from a bottom corner to the opposite top corner?",
      choices: ["26 inches", "34 inches", "28 inches"],
      correct: 0,
    },
    sort: {
      prompt:
        "Match each 2D or 3D right-triangle problem to its exact missing side length.",
      pairs: [
        ["Legs 9 m and 12 m; find hypotenuse", "15 m"],
        ["Hypotenuse 25 cm and one leg 7 cm; find other leg", "24 cm"],
        ["Legs 5 ft and 5 ft; find hypotenuse", "√50 ft"],
        [
          "Right cone with radius 6 in and height 8 in; find slant height",
          "10 in",
        ],
      ],
    },
    check: {
      prompt:
        "A square pyramid has a base edge of 12 cm and a vertical height of 8 cm from the center of the base to the apex. What is the slant height along a triangular face from the midpoint of a base edge to the apex?",
      choices: ["14 cm", "10 cm", "√208 cm"],
      correct: 1,
    },
    reteach:
      "Draw an arrow from the 90° box straight across to the hypotenuse and label it c before writing a single number. If c is the missing side, you ADD the squared legs; if a leg is missing, you SUBTRACT so the leg comes out shorter than c. On pyramids and cones, check whether a base measurement is a full edge or diameter—you need HALF the base edge (or the radius) as the horizontal leg of the internal right triangle.",
    transfer: {
      setting: "Installing a radio mast",
      prompt:
        "A stabilizing guy wire runs straight from the top of a 20-meter vertical antenna tower to a ground anchor 21 meters from the tower's base. What is the exact length of the wire?",
      choices: ["41 meters", "25 meters", "29 meters"],
      correct: 2,
    },
    show: {
      prompt:
        "A rectangular equipment locker has interior dimensions 12 inches wide, 16 inches deep, and 15 inches high. Find the exact length of its interior 3D diagonal.",
      choices: ["25 inches", "35 inches", "43 inches"],
      correct: 0,
      rubric: {
        what: "applying the Pythagorean Theorem to find unknown side lengths in 2D and 3D right-triangle problems",
        notYet:
          "Adds c² + a² when solving for a leg, or forgets to take the final square root after summing squares.",
        partly:
          "Solves standard 2D right-triangle problems accurately, yet uses the full base edge of a pyramid or stops at the base diagonal on a 3D prism.",
        yes: "Identifies legs and hypotenuses accurately in both 2D and 3D figures and applies the Pythagorean Theorem cleanly to compute missing lengths.",
      },
    },
  },

  "ccss.math.8.g.b.8": {
    materials:
      "four-quadrant coordinate grids, right-triangle leg highlighters, centimeter rulers, and dry-erase boards",
    teach:
      "Finding the straight-line distance between two points (x₁, y₁) and (x₂, y₂) on a coordinate plane uses a right triangle drawn parallel to the axes. Move horizontally from x₁ to x₂ to form a leg of length |x₂ - x₁| and vertically from y₁ to y₂ to form a leg of length |y₂ - y₁|; the diagonal segment connecting the two points is the hypotenuse, giving d = √((x₂ - x₁)² + (y₂ - y₁)²). For example, from (-3, 2) to (5, 8), the horizontal leg spans |5 - (-3)| = 8 and the vertical leg spans |8 - 2| = 6, so d = √(8² + 6²) = √100 = 10 units.",
    guided: {
      prompt:
        "Construct a coordinate right triangle between A(-2, 1) and B(3, 13) to find the exact straight-line distance AB.",
      choices: ["17 units", "13 units", "11 units"],
      correct: 1,
      hint: "Find the horizontal leg |3 - (-2)| = 5 and the vertical leg |13 - 1| = 12, then compute √(5² + 12²).",
    },
    practice: {
      prompt:
        "Calculate the exact distance between points P(-4, -5) and Q(4, 10) in the coordinate plane.",
      choices: ["23 units", "15 units", "17 units"],
      correct: 2,
    },
    sort: {
      prompt:
        "Match each pair of coordinate points on the left to the exact distance between them on the right.",
      pairs: [
        ["(1, 2) and (4, 6)", "5 units"],
        ["(-3, 4) and (3, -4)", "10 units"],
        ["(0, -1) and (2, 3)", "√20 units"],
        ["(-5, 2) and (2, 2)", "7 units"],
      ],
    },
    check: {
      prompt:
        "Triangle XYZ has vertices X(1, 1), Y(5, 4), and Z(5, 1) on a coordinate grid. What is the exact perimeter of △XYZ?",
      choices: ["12 units", "14 units", "10 units"],
      correct: 0,
    },
    reteach:
      "When points sit in different quadrants, watch sign subtraction carefully: moving from x = -4 to x = +4 crosses zero and covers 8 grid units, NOT 0 units! Sketch the right-angle corner at (x₂, y₁), count or compute both positive leg lengths first, and then apply a² + b² = c². If the sum of squares is not a perfect square—like 81 + 16 = 97—write √97 for the exact distance.",
    transfer: {
      setting: "Planning a drone delivery route",
      prompt:
        "On a campus grid where 1 unit equals 10 meters, an automated drone flies straight from the library at (-6, 4) to the science lab at (3, -8). How many meters long is the direct flight?",
      choices: ["210 meters", "150 meters", "120 meters"],
      correct: 1,
    },
    show: {
      prompt:
        "Determine the exact distance between M(-7, 3) and N(2, 7) in the coordinate plane, leaving your answer in exact radical form.",
      choices: ["√65 units", "√41 units", "√97 units"],
      correct: 2,
      rubric: {
        what: "applying the Pythagorean Theorem to calculate distances between coordinate points",
        notYet:
          "Adds horizontal and vertical leg lengths directly instead of squaring them, or subtracts magnitudes incorrectly across negative axes.",
        partly:
          "Computes first-quadrant distances accurately, yet makes sign slips when finding |x₂ - x₁| or |y₂ - y₁| across opposite quadrants.",
        yes: "Determines horizontal and vertical leg lengths accurately across all four quadrants and computes exact coordinate distances using the Pythagorean Theorem.",
      },
    },
  },

  "ccss.math.8.g.c.9": {
    materials:
      "transparent geometric solids (cone, cylinder, sphere), radius-versus-diameter cards, volume formula mat, and dry-erase boards",
    teach:
      "Curved three-dimensional solids share three closely connected volume formulas using radius r and height h. A cylinder has volume V = πr²h (circular base area times height); a cone with the exact same radius and height holds one-third as much, V = (1/3)πr²h; and a sphere of radius r has volume V = (4/3)πr³. Always check whether a problem provides diameter d instead of radius r = d / 2 before substituting. For example, a cone with diameter 6 cm (so r = 3 cm) and height 10 cm has exact volume (1/3)π(3²)(10) = 30π cm³.",
    guided: {
      prompt:
        "A cylindrical water tumbler has radius 4 cm and height 9 cm. Find its exact volume in terms of π.",
      choices: ["144π cm³", "72π cm³", "48π cm³"],
      correct: 0,
      hint: "Square the radius 4 first to get base area 16π, then multiply by the height 9.",
    },
    practice: {
      prompt:
        "Calculate the exact volume, in terms of π, of a solid sphere whose diameter is 12 inches.",
      choices: ["2,304π in³", "288π in³", "144π in³"],
      correct: 1,
    },
    sort: {
      prompt:
        "Match each curved solid and its dimensions to its exact volume expressed in terms of π.",
      pairs: [
        ["Cylinder: radius 5 cm, height 6 cm", "150π cm³"],
        ["Cone: radius 5 cm, height 6 cm", "50π cm³"],
        ["Sphere: radius 3 cm", "36π cm³"],
        ["Cone: diameter 12 cm, height 7 cm", "84π cm³"],
      ],
    },
    check: {
      prompt:
        "A cone and a cylinder have the exact same base radius and the exact same height. If the cone holds 54π cm³ of sand, what is the exact volume of the cylinder?",
      choices: ["18π cm³", "108π cm³", "162π cm³"],
      correct: 2,
    },
    reteach:
      "Anchor all three formulas to a single cylinder of radius r and height h: V_cylinder = πr²h. A matching cone fills exactly 1/3 of that cylinder, so divide by 3. A sphere of radius r fits snugly inside a cylinder of height 2r (volume 2πr³) and fills exactly 2/3 of it, giving (2/3)(2πr³) = (4/3)πr³. Circle the word 'diameter' whenever it appears so you halve it to radius r BEFORE squaring or cubing.",
    transfer: {
      setting: "In a culinary design kitchen",
      prompt:
        "A pastry chef pairs a conical piping bag (radius 3 in, height 8 in) with a hemispherical mixing bowl (half of a sphere of radius 3 in). What is the combined exact volume of both containers?",
      choices: ["42π in³", "60π in³", "90π in³"],
      correct: 0,
    },
    show: {
      prompt:
        "A cylindrical rain barrel holds an exact volume of 180π cubic feet and has a circular base radius of 6 feet. What is the height of the rain barrel?",
      choices: ["15 feet", "5 feet", "30 feet"],
      correct: 1,
      rubric: {
        what: "applying volume formulas for cones, cylinders, and spheres to solve mathematical and real-world problems",
        notYet:
          "Substitutes diameter directly for radius, squares the radius instead of cubing it for a sphere, or omits the 1/3 factor on a cone.",
        partly:
          "Computes direct volumes of cylinders and cones accurately, yet slips on hemispheres, diameter conversions, or solving backward for height.",
        yes: "Selects and applies cone, cylinder, and sphere volume formulas accurately, handles diameter-to-radius conversions, and solves composite and missing-dimension problems.",
      },
    },
  },

  // =========================================================================
  // THE NUMBER SYSTEM (2 skills)
  // =========================================================================

  "ccss.math.8.ns.a.1": {
    materials:
      "rational-versus-irrational sorting mats, long-division remainder strips, repeating-decimal algebra cards, and dry-erase boards",
    teach:
      "Every real number is either rational or irrational. A rational number can be written as a ratio of integers a/b (b ≠ 0), and its decimal expansion either terminates (ends in repeating 0s, such as 3/8 = 0.375) or settles into a repeating cycle (such as 5/11 = 0.4545 repeating). An irrational number—including π and square roots of non-perfect squares like √2 or √15—has a decimal expansion that continues forever with no repeating block. To turn a repeating decimal like x = 0.4̅ into a fraction, multiply by 10 so the repeating tail cancels: 10x - x = 4, giving 9x = 4 and x = 4/9.",
    guided: {
      prompt:
        "Use algebraic subtraction to convert the repeating decimal 0.7̅ (the digit 7 repeating infinitely) into a fraction in lowest terms.",
      choices: ["7/10", "7/11", "7/9"],
      correct: 2,
      hint: "Let x = 0.7̅, multiply both sides by 10 to get 10x = 7.7̅, and subtract x from 10x to eliminate the repeating decimal tail.",
    },
    practice: {
      prompt:
        "Convert the repeating decimal 0.2̅7̅ (where the two-digit block 27 repeats infinitely) into a simplified fraction.",
      choices: ["3/11", "27/100", "3/10"],
      correct: 0,
    },
    sort: {
      prompt:
        "Classify each real number on the left as Rational or Irrational on the right.",
      pairs: [
        ["√49", "Rational"],
        ["√15", "Irrational"],
        ["-2.36 (36 repeating)", "Rational"],
        ["π / 2", "Irrational"],
      ],
    },
    check: {
      prompt:
        "Which simplified fraction is exactly equal to the repeating decimal 1.6̅ (1 followed by repeating 6s)?",
      choices: ["8/5", "5/3", "16/9"],
      correct: 1,
    },
    reteach:
      "Long division proves why every fraction a/b eventually repeats: when dividing by b, only b possible remainders exist (0 through b - 1), so either a remainder reaches 0 (terminating) or an earlier remainder comes back and locks the digits into a cycle. When converting back to a fraction, shift the decimal by powers of 10 until two equations share the EXACT same infinite repeating tail—even when a non-repeating digit sits in front, such as comparing 100x and 10x for 0.45̅.",
    transfer: {
      setting: "In a precision machine shop",
      prompt:
        "A CAD readout lists a pin diameter as 0.45̅ inches (4 in the tenths place, followed by repeating 5s). What exact simplified fraction equals 0.45̅?",
      choices: ["9/20", "5/11", "41/90"],
      correct: 2,
    },
    show: {
      prompt:
        "Examine the three number lists below and identify the list that contains ONLY irrational numbers.",
      choices: [
        "√3, π, and √20",
        "√9, π, and √5",
        "0.8 (8 repeating), √7, and -4/9",
      ],
      correct: 0,
      rubric: {
        what: "classifying rational and irrational numbers and converting repeating decimals into equivalent fractions",
        notYet:
          "Treats repeating decimals as irrational or classifies perfect-square radicals like √9 and √49 as irrational.",
        partly:
          "Classifies rational and irrational numbers accurately and converts pure one-digit repeaters like 0.7̅, yet slips on multi-digit or delayed repeaters like 0.45̅.",
        yes: "Distinguishes rational from irrational numbers reliably and converts both pure and delayed repeating decimals into simplified fractions accurately.",
      },
    },
  },

  "ccss.math.8.ns.a.2": {
    materials:
      "zoomable number-line strips, perfect-square benchmark charts, decimal-squaring workmats, and dry-erase boards",
    teach:
      "Although irrational numbers have infinite non-repeating decimals, rational approximations pin them down to any accuracy we need for comparing, plotting, and estimating expressions. First sandwich a square root between consecutive perfect squares: since 25 < 30 < 36, we know 5 < √30 < 6. Next refine to tenths by squaring test decimals: 5.4² = 29.16 and 5.5² = 30.25, placing √30 between 5.4 and 5.5 (much closer to 5.5). Similarly, bracketing 3.14 < π < 3.15 and squaring gives 9.8596 < π² < 9.9225, placing π² just under 10.",
    guided: {
      prompt:
        "Use decimal squaring to determine which two consecutive tenths tightly bracket √19 on the number line.",
      choices: [
        "Between 4.2 and 4.3",
        "Between 4.3 and 4.4",
        "Between 4.4 and 4.5",
      ],
      correct: 1,
      hint: "Compute 4.3² = 18.49 and 4.4² = 19.36, then verify where 19 sits between those two squares.",
    },
    practice: {
      prompt:
        "Arrange the three real numbers √45, 2π, and 6.8 in order from least to greatest.",
      choices: ["√45, 2π, 6.8", "6.8, √45, 2π", "2π, √45, 6.8"],
      correct: 2,
    },
    sort: {
      prompt:
        "Match each irrational expression on the left to the consecutive whole numbers that bracket it on the right.",
      pairs: [
        ["√53", "Between 7 and 8"],
        ["π²", "Between 9 and 10"],
        ["2√10", "Between 6 and 7"],
        ["√115", "Between 10 and 11"],
      ],
    },
    check: {
      prompt:
        "Which decimal rounded to the nearest tenth is the closest rational approximation of √74?",
      choices: ["8.6", "8.4", "8.8"],
      correct: 0,
    },
    reteach:
      "Treat irrational estimation like a two-stage zoom lens. Stage 1 traps √n between two whole numbers using nearby perfect squares (for √74, 8² = 64 and 9² = 81). Stage 2 checks the midpoint 8.5² = 72.25; since 74 is slightly above 72.25, test 8.6² = 73.96—just 0.04 away! When comparing an expression like 2√10 against 6.5, squaring both positive values (40 versus 42.25) gives an instant, error-free comparison.",
    transfer: {
      setting: "In a backyard landscaping project",
      prompt:
        "A square stone patio has an area of 55 square meters, making each edge √55 meters long. Which pair of consecutive tenths traps the exact edge length?",
      choices: [
        "Between 7.2 m and 7.3 m",
        "Between 7.4 m and 7.5 m",
        "Between 7.5 m and 7.6 m",
      ],
      correct: 1,
    },
    show: {
      prompt:
        "Approximate the value of π² + √2 to the nearest tenth using rational benchmarks (π ≈ 3.14 and √2 ≈ 1.41).",
      choices: ["10.6", "12.1", "11.3"],
      correct: 2,
      rubric: {
        what: "approximating irrational numbers with rationals to compare, locate on a number line, and estimate expressions",
        notYet:
          "Divides the radicand by 2 instead of bracketing between squares, or treats π² as 2π.",
        partly:
          "Identifies the surrounding consecutive integers accurately, yet misses the closer tenth when refining or comparing irrational expressions.",
        yes: "Refines rational bounds to tenths accurately, orders irrational and rational values cleanly, and estimates compound expressions like π² + √2.",
      },
    },
  },

  // =========================================================================
  // STATISTICS AND PROBABILITY (4 skills)
  // =========================================================================

  "ccss.math.8.sp.a.1": {
    materials:
      "bivariate scatter-plot cards, four-feature analysis checklists (direction, form, clusters, outliers), coordinate grids, and dry-erase boards",
    teach:
      "A scatter plot graphs paired numerical measurements (x, y) to uncover relationships across a dataset. Mathematicians describe every scatter plot using four core features: direction (positive association rises from left to right, negative association falls from left to right, and no association shows a scattered directionless cloud), form (linear follows a straight band while nonlinear curves or arches), clusters (tight separated groupings of points), and outliers (isolated strays lying far away from the main pattern).",
    guided: {
      prompt:
        "A scatter plot of daily outdoor temperature (x) versus home heating gas used (y) slopes steadily downward in a narrow straight band, with one isolated point showing unusually high gas use on a warm day. How should this plot be described?",
      choices: [
        "Negative linear association with one outlier",
        "Positive linear association with two clusters",
        "Nonlinear association with no outliers",
      ],
      correct: 0,
      hint: "Check direction (y decreases as x increases), shape (straight band), and the isolated stray point.",
    },
    practice: {
      prompt:
        "A scatter plot tracks a tossed basketball's height over time: points climb upward from 0 to 1.2 seconds, reach a peak, and curve symmetrically downward to 2.4 seconds. What type of association appears?",
      choices: [
        "Strong positive linear association",
        "Nonlinear association",
        "No association between time and height",
      ],
      correct: 1,
    },
    sort: {
      prompt:
        "Match each paired-measurement dataset on the left to the scatter-plot pattern it produces on the right.",
      pairs: [
        [
          "As car mileage rises, resale price falls steadily along a straight band",
          "Negative linear association",
        ],
        [
          "Shoe size plotted against the last two digits of a phone number",
          "No association",
        ],
        [
          "Two tight groups of trees: saplings near (2, 4) and mature oaks near (15, 28)",
          "Two distinct clusters with positive trend",
        ],
        [
          "As study hours rise, quiz scores rise steadily in a straight band",
          "Positive linear association",
        ],
      ],
    },
    check: {
      prompt:
        "In a scatter plot of weekly practice hours (x) versus free-throw percent (y), nearly all points hug a straight upward band from (1, 45) to (8, 88), while one point sits alone at (7, 22). What does (7, 22) represent?",
      choices: [
        "The y-intercept of the dataset",
        "Evidence that the association is negative",
        "An outlier falling well below the main positive linear trend",
      ],
      correct: 2,
    },
    reteach:
      "Run the four-part scan—Direction, Form, Clusters, Outliers—on every scatter plot before naming it. Hold a clear straightedge over the cloud: if the points bend away into an arch or U-shape, the association is nonlinear rather than 'no association' (no association means zero predictable pattern at all). And remember that a single stray outlier never erases a strong trend formed by the rest of the points.",
    transfer: {
      setting: "In a lake ecology survey",
      prompt:
        "Scientists plot lake depth in meters (x) against water temperature in °C (y). Readings drop steadily from 24°C near the surface to 8°C at 20 meters along a tight straight band with no stray points. Which description fits?",
      choices: [
        "Negative linear association with no apparent outliers",
        "Positive nonlinear association with a single cluster",
        "No association between depth and temperature",
      ],
      correct: 0,
    },
    show: {
      prompt:
        "A sneaker study plots shoe length (x) against weight (y), showing one dense oval around (19 cm, 340 g) for elementary shoes and a second dense oval around (26 cm, 560 g) for middle-school shoes, with almost no points between them. Which scatter-plot description is most accurate?",
      choices: [
        "A single negative linear band with an outlier",
        "Two distinct clusters within an overall positive association",
        "A symmetrical U-shaped nonlinear curve",
      ],
      correct: 1,
      rubric: {
        what: "constructing and interpreting scatter plots for association direction, linearity, clusters, and outliers",
        notYet:
          "Confuses nonlinear curved patterns with having no association, or reverses positive and negative slope directions.",
        partly:
          "Identifies positive and negative linear trends accurately, yet overlooks distinct clustering or mislabels a stray point.",
        yes: "Interprets scatter plots accurately across all four structural features—direction, linearity/nonlinearity, clusters, and outliers.",
      },
    },
  },

  "ccss.math.8.sp.a.2": {
    materials:
      "scatter-plot transparencies, clear straightedges or uncooked spaghetti strands, residual measuring strips, and dry-erase boards",
    teach:
      "When a scatter plot displays a linear association, an informal line of best fit summarizes the trend with one straight line. A good fitted line passes directly down the center of the data cloud—following the cloud's angle while balancing roughly equal numbers of points close above and close below across the entire horizontal span—so vertical distances (residuals) from data points to the line stay small. A line of best fit does NOT need to pass through (0, 0) or connect the leftmost and rightmost points if either endpoint sits off center.",
    guided: {
      prompt:
        "Twelve plotted points follow a tight upward band. Line A lies above 11 of the 12 points; Line B passes through (0, 0) below 10 points; Line C runs down the center with 6 points slightly above and 6 slightly below across the full range. Which line is the strongest informal fit?",
      choices: [
        "Line A, because it forms an upper boundary for the data",
        "Line B, because every trend line must start at the origin",
        "Line C, because it tracks the center with balanced points above and below",
      ],
      correct: 2,
      hint: "Judge fit by closeness to all points across the full x-range—not by forcing the line through (0, 0) or capping the top.",
    },
    practice: {
      prompt:
        "Why does connecting only the leftmost point and rightmost point of a scatter plot frequently produce a poor line of best fit?",
      choices: [
        "End points can sit away from the main trend and tilt the line off center",
        "A line of best fit must never touch any actual plotted data point",
        "Two points cannot determine the slope of a straight line",
      ],
      correct: 0,
    },
    sort: {
      prompt:
        "Match each candidate trend line drawn on a scatter plot to the accurate evaluation of its fit.",
      pairs: [
        [
          "Passes through the middle of the cloud with small vertical gaps both above and below",
          "Strong line of best fit",
        ],
        [
          "Matches the slope but sits 5 units above every plotted point",
          "Poor fit: shifted vertically too high",
        ],
        [
          "Balances 5 points above on the left and 5 below on the right",
          "Poor fit: tilted at the wrong slope",
        ],
        [
          "Drawn straight across a strongly U-shaped parabola of points",
          "Linear model is inappropriate for nonlinear data",
        ],
      ],
    },
    check: {
      prompt:
        "Six paired observations lie at (1, 5), (2, 7), (3, 8), (4, 11), (5, 13), and (6, 15). Which linear equation gives the closest line of best fit?",
      choices: ["y = 2x + 7", "y = 2x + 3", "y = -2x + 15"],
      correct: 1,
    },
    reteach:
      "Lay a thin transparent ruler over the scatter plot and adjust two controls independently: tilt (slope) and vertical shift (intercept). Watch for the classic balance trap—having 5 points above on the left and 5 below on the right gives equal counts, yet the line is tilted at the wrong slope! Test candidate equations by plugging in a few x-values from the dataset and comparing the predicted y-values to the actual y-values.",
    transfer: {
      setting: "Reviewing track training logs",
      prompt:
        "Eight data points pairing training weeks (x) with 400-meter finish time in seconds (y) are (1, 78), (2, 75), (3, 74), (4, 72), (5, 69), (6, 68), (7, 65), and (8, 64). Which equation best fits this downward linear trend?",
      choices: ["y = 2x + 60", "y = -2x + 70", "y = -2x + 80"],
      correct: 2,
    },
    show: {
      prompt:
        "Two students fit lines to the scatter plot (2, 10), (4, 15), (6, 18), (8, 22), and (10, 26): Student 1 chooses y = 2x + 6, and Student 2 chooses y = 2x + 2. Which line is the better fit, and why?",
      choices: [
        "Student 1's line y = 2x + 6, because points lie within 1 unit of it while Student 2's sits 4 to 5 units too low",
        "Student 2's line y = 2x + 2, because its y-intercept is closer to zero",
        "Both lines fit equally well because they share the same slope of 2",
      ],
      correct: 0,
      rubric: {
        what: "informally fitting straight lines to linear scatter plots and assessing closeness of data points to the line",
        notYet:
          "Forces every fitted line through (0, 0), connects only extreme endpoints, or fits a straight line to clearly curved data.",
        partly:
          "Matches the general positive or negative direction of a cloud, yet accepts lines shifted noticeably above or below the data center.",
        yes: "Fits centered trend lines accurately and evaluates competing linear models quantitatively by checking closeness of points to the line.",
      },
    },
  },

  "ccss.math.8.sp.a.3": {
    materials:
      "fitted-line equation cards, slope-and-intercept unit-translation strips, scientific calculators, and dry-erase boards",
    teach:
      "Once a linear model y = mx + b is fitted to bivariate measurement data, its slope m tells the predicted average change in y for each 1-unit increase in x, and its y-intercept b gives the predicted value of y when x = 0 (provided x = 0 makes sense in context). We put the fitted equation to work in two ways: substituting a known x to predict y, or solving backward for x to hit a target value of y. For example, in a biology study where seedling height h (mm) after w weeks is h = 11.5w + 14, the slope predicts 11.5 mm of growth per week, the intercept predicts a 14 mm starting height, and week 6 predicts h = 11.5(6) + 14 = 83 mm.",
    guided: {
      prompt:
        "A linear model fitted to class data is s = 4.5h + 58, where h is weekly study hours and s is predicted exam score. What does the slope 4.5 represent in this context?",
      choices: [
        "A student who studies 0 hours is predicted to score 4.5 points",
        "Each extra hour of weekly study predicts an average gain of 4.5 exam points",
        "Studying 4.5 hours predicts a score of 58 points",
      ],
      correct: 1,
      hint: "Attach the units of y (exam points) per 1 unit of x (1 hour of weekly study) to the coefficient multiplying h.",
    },
    practice: {
      prompt:
        "A bakery's fitted model for daily hot-cocoa cups sold (c) based on outdoor temperature in °F (t) is c = -3.2t + 260. How many cups are predicted to sell on a 50°F day?",
      choices: ["160 cups", "420 cups", "100 cups"],
      correct: 2,
    },
    sort: {
      prompt:
        "Match each feature or calculation for the fitted model y = 1.8x + 24 (plant mass y in grams after x days) to its interpretation.",
      pairs: [
        ["Slope 1.8", "Predicted average gain of 1.8 grams per day"],
        ["y-intercept 24", "Predicted mass of 24 grams on Day 0"],
        ["Value of y when x = 10", "Predicted mass of 42 grams on Day 10"],
        [
          "Solution for x when y = 51",
          "15 days needed to reach a predicted mass of 51 grams",
        ],
      ],
    },
    check: {
      prompt:
        "A fitted pricing model for used sedans is P = -1,800a + 24,500, where a is age in years and P is predicted price in dollars. What do the y-intercept and slope tell us?",
      choices: [
        "A new car's predicted price is $24,500, dropping by about $1,800 each year",
        "A car loses $24,500 per year from an initial value of $1,800",
        "A car's price increases by $1,800 every year after age 24",
      ],
      correct: 0,
    },
    reteach:
      "Write the slope as a labeled fraction—(change in y-units) / (1 x-unit)—so the real-world sentence writes itself, including the word 'predicted' or 'on average' since real scatter-plot points vary slightly around the line. Before computing a prediction, check which variable you were given: substitute directly if given x, or set up a two-step linear equation if given y and asked to find x.",
    transfer: {
      setting: "At a school science fair",
      prompt:
        "Students fit the linear model d = 2.4m + 18 to spring-stretch data, where m is hanging mass in grams and d is total spring length in centimeters. What hanging mass m predicts a total length of 42 cm?",
      choices: ["18 grams", "10 grams", "25 grams"],
      correct: 1,
    },
    show: {
      prompt:
        "An energy audit models monthly room heating cost k (dollars) from square feet of added insulation w as k = -0.6w + 48. Interpret the slope -0.6 and find the predicted monthly cost when w = 35 sq ft.",
      choices: [
        "Drops $0.60 per sq ft; predicted cost $69",
        "Drops $48 per sq ft; predicted cost $27",
        "Drops $0.60 per sq ft; predicted cost $27",
      ],
      correct: 2,
      rubric: {
        what: "using fitted linear equations to make predictions and interpret slope and intercept in bivariate measurement contexts",
        notYet:
          "Swaps the meaning of slope and y-intercept, or adds instead of subtracting when evaluating a negative slope.",
        partly:
          "Evaluates forward predictions from x accurately, yet misstates units on the slope or slips when solving backward for x from a target y.",
        yes: "Interprets slope and intercept accurately in context units and computes both forward predictions and backward target values cleanly.",
      },
    },
  },

  "ccss.math.8.sp.a.4": {
    materials:
      "two-way frequency table mats, row-percent calculation templates, categorical survey cards, and dry-erase boards",
    teach:
      "A two-way table cross-tabulates counts for two categorical variables across rows and columns, with marginal totals summing each row and column. Because two groups rarely contain the exact same number of people, raw cell counts can mislead when checking for an association. Instead, compute conditional relative frequencies by dividing each cell by its row total (or column total) and comparing percents across categories. For instance, if 36 of 60 band members (60%) join robotics while only 12 of 40 non-band members (30%) join robotics, the 60%-versus-30% gap provides clear evidence of an association.",
    guided: {
      prompt:
        "In a survey of 100 eighth graders, 40 have a weeknight curfew (30 sleep at least 8 hours) and 60 do not (24 sleep at least 8 hours). What are the row relative frequencies for sleeping at least 8 hours?",
      choices: [
        "75% with a curfew and 40% without a curfew",
        "30% with a curfew and 24% without a curfew",
        "54% with a curfew and 46% without a curfew",
      ],
      correct: 0,
      hint: "Divide each cell by its OWN row total: compute 30 / 40 for students with a curfew and 24 / 60 for students without one.",
    },
    practice: {
      prompt:
        "A two-way table surveys 80 middle-schoolers about bike ownership and club membership: 35 of 50 bike owners belong to a club, and 21 of 30 non-owners belong to a club. Do the data suggest an association between owning a bike and joining a club?",
      choices: [
        "Yes, because 35 bike owners is much larger than 21 non-owners",
        "No, because 70% of both groups belong to a club",
        "Yes, because more students own bikes than do not own bikes",
      ],
      correct: 1,
    },
    sort: {
      prompt:
        "Match each question about a 120-student survey (Row 1: 48 gamers, 36 buy snacks; Row 2: 72 non-gamers, 18 buy snacks) to its exact value.",
      pairs: [
        ["Total students who buy snacks", "54 students"],
        ["Row relative frequency of gamers who buy snacks", "75%"],
        ["Row relative frequency of non-gamers who buy snacks", "25%"],
        ["Overall percent of all 120 students who buy snacks", "45%"],
      ],
    },
    check: {
      prompt:
        "A two-way table of 150 students records 90 athletes (54 honor roll, 36 not honor roll) and 60 non-athletes (unknown honor roll, 24 not honor roll). How many non-athletes are on the honor roll, and what percent of non-athletes is that?",
      choices: [
        "24 students, or 40% of non-athletes",
        "36 students, or 24% of non-athletes",
        "36 students, or 60% of non-athletes",
      ],
      correct: 2,
    },
    reteach:
      "Raw counts hide unequal group sizes—35 out of 50 (70%) and 21 out of 30 (70%) look different as raw numbers yet represent the exact same share! Always ask 'percent of WHOM?' to pick the right denominator: divide by the row total for row relative frequencies, by the column total for column relative frequencies, and by the grand total only for an overall share of the entire sample. Similar percents across rows mean no association; wide percent gaps indicate an association.",
    transfer: {
      setting: "In a school library study",
      prompt:
        "Among 80 students who read e-books, 20 prefer mystery novels; among 120 students who read print books, 60 prefer mystery novels. What do conditional relative frequencies reveal?",
      choices: [
        "An association: 50% of print readers prefer mystery compared with 25% of e-book readers",
        "No association: both groups contain at least 20 mystery fans",
        "An association: e-book readers prefer mystery more because 20 is one-quarter of 80",
      ],
      correct: 0,
    },
    show: {
      prompt:
        "A cafeteria survey of 200 students shows 110 pack lunch (88 bring a reusable bottle, 22 do not) and 90 buy lunch (36 bring a reusable bottle, 54 do not). Compute the row relative frequencies for bringing a reusable bottle and decide whether an association exists.",
      choices: [
        "44% of packers vs. 18% of buyers, showing no association",
        "80% of packers vs. 40% of buyers, showing an association",
        "80% of packers vs. 60% of buyers, showing no association",
      ],
      correct: 1,
      rubric: {
        what: "constructing two-way frequency tables and using conditional relative frequencies to evaluate categorical associations",
        notYet:
          "Judges association directly from raw cell counts without accounting for unequal row totals, or divides every cell by the grand total instead of row totals.",
        partly:
          "Fills in missing marginal and interior table counts accurately, yet confuses joint percents (out of grand total) with conditional row percents.",
        yes: "Completes two-way frequency tables accurately, computes conditional relative frequencies with the proper denominators, and judges categorical association soundly.",
      },
    },
  },
};
