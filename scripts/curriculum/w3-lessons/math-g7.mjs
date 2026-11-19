/**
 * Wave 3 authored skill lessons — Math Grade 7 (36 skills).
 *
 * Compiled into `math-g7-lessons-fall-2026.ts` by
 * `scripts/curriculum/k12-9-wave3-lesson-packs.mjs`.
 */
export const lessons = {
  // =========================================================================
  // EXPRESSIONS AND EQUATIONS (5 skills)
  // =========================================================================

  "ccss.math.7.ee.a.1": {
    materials:
      "rational-coefficient algebra tiles, area-model mats, fraction-decimal conversion strips, and dry-erase boards",
    teach:
      "Linear expressions with rational coefficients follow the same commutative, associative, and distributive properties as whole-number expressions. To expand and simplify (-2/3)(6x - 9) + 5x, distribute -2/3 to BOTH terms inside the parentheses: (-2/3)(6x) = -4x and (-2/3)(-9) = +6, then combine -4x + 5x to reach x + 6. When subtracting a parenthesized expression, distribute -1 across every term inside so each sign flips cleanly. Factoring works in reverse by pulling out a common rational factor, such as rewriting 1.5y - 4.5 as 1.5(y - 3).",
    guided: {
      prompt:
        "Expand the parentheses and combine like terms to simplify (1/2)(8x - 6) + 3x.",
      choices: ["7x - 3", "7x - 6", "11x - 3"],
      correct: 0,
      hint: "Multiply 1/2 by both 8x and -6 first, then combine the two x-terms.",
    },
    practice: {
      prompt:
        "Subtract the two linear expressions and write the simplified result: (5.4m - 2.1) - (1.8m - 4.5).",
      choices: ["3.6m - 6.6", "3.6m + 2.4", "7.2m + 2.4"],
      correct: 1,
    },
    sort: {
      prompt:
        "Match each linear expression on the left to its equivalent expanded or factored form on the right.",
      pairs: [
        ["(3/4)(12a - 8)", "9a - 6"],
        ["6a - 15", "3(2a - 5)"],
        ["-2(3a - 4) + a", "-5a + 8"],
        ["2.5a + 7.5", "2.5(a + 3)"],
      ],
    },
    check: {
      prompt:
        "Factor out 4/5 from the expression (4/5)k - 12/5 to write an equivalent product.",
      choices: ["(4/5)(k - 12)", "4(k - 3/5)", "(4/5)(k - 3)"],
      correct: 2,
    },
    reteach:
      "Picture an area-model rectangle divided into two rooms when expanding a rational multiplier: place the outside factor along the left edge and each term inside the parentheses across the top with its own sign attached. For -3(2n - 5), the left room holds (-3)(2n) = -6n and the right room holds (-3)(-5) = +15, preventing dropped negatives. Before combining like terms, box every variable term together with the sign immediately in front of it, and circle every constant term separately.",
    transfer: {
      setting: "In a woodworking shop",
      prompt:
        "A rectangular tabletop has length 3.5w + 4 inches and width 1.5w - 1 inches. Which simplified expression represents the tabletop's perimeter?",
      choices: ["10w + 6", "5w + 3", "10w + 10"],
      correct: 0,
    },
    show: {
      prompt:
        "Expand and combine like terms to write (-3/2)(4n + 10) + 8n - 1 in simplest linear form.",
      choices: ["2n + 14", "2n - 16", "-14n - 16"],
      correct: 1,
      rubric: {
        what: "adding, subtracting, factoring, and expanding linear expressions with rational coefficients",
        notYet:
          "Distributes only to the first term inside parentheses or keeps original signs when subtracting a grouped expression.",
        partly:
          "Combines like integer terms accurately, yet slips on negative signs or fractional factors during expansion or factoring.",
        yes: "Applies the distributive, commutative, and associative properties accurately with fractions, decimals, and signed terms.",
      },
    },
  },

  "ccss.math.7.ee.a.2": {
    materials:
      "percent-multiplier bar models, price-tag expression cards, perimeter sketches, and dry-erase boards",
    teach:
      "Rewriting an expression in an equivalent form reveals how the quantities in a problem truly relate. Suppose a jacket priced at p dollars goes on sale for 15% off, modeled by p - 0.15p. Factoring out p turns p - 0.15p into (1 - 0.15)p = 0.85p, immediately revealing that a 15% discount means paying 85% of the original price in a single multiplication. Likewise, rewriting subtotal plus 8% sales tax from a + 0.08a into 1.08a shows that an 8% increase multiplies the original value by 1.08.",
    guided: {
      prompt:
        "A bookstore increases the price b of a hardcover novel by 12%, written as b + 0.12b. Which equivalent expression shows the single multiplier applied to b?",
      choices: ["0.12b", "1.12b", "b + 1.12"],
      correct: 1,
      hint: "Rewrite b as 1.00b, then combine the like terms 1.00b + 0.12b.",
    },
    practice: {
      prompt:
        "An electronics shop marks down an item priced at c dollars by 25%, represented by c - 0.25c. What relationship becomes immediately clear when this expression is rewritten as 0.75c?",
      choices: [
        "The shopper saves 75% of the initial price",
        "The tag drops by exactly twenty-five dollars",
        "The shopper pays three-quarters of the initial price",
      ],
      correct: 2,
    },
    sort: {
      prompt:
        "Match each rewritten expression to the real-world relationship its form makes transparent.",
      pairs: [
        ["1.07s", "A 7% increase added onto s"],
        ["0.80p", "A 20% discount taken off p"],
        ["4(s + 2)", "Four equal sides each lengthened by 2"],
        ["0.65m", "A 35% reduction taken off m"],
      ],
    },
    check: {
      prompt:
        "Each side of a square garden of length s is extended by 3 feet, giving perimeter (s + 3) + (s + 3) + (s + 3) + (s + 3) = 4s + 12. What fact does the form 4s + 12 highlight?",
      choices: [
        "The total perimeter increases by 12 feet beyond the original perimeter 4s",
        "Each individual side of the square garden increases by 12 feet",
        "The interior area of the square garden grows by 12 square feet",
      ],
      correct: 0,
    },
    reteach:
      "Treat a lone variable like x as 1x, or 100% of the starting quantity, whenever percents enter an expression. Draw a 100% tape diagram split into parts: adding 0.18x attaches an 18% block to make a 118% bar (1.18x), while subtracting 0.30x trims off a 30% block to leave a 70% bar (0.70x). Two equivalent expressions always produce the exact same number for any test value you plug in, yet one form often exposes the shortcut or rate at a glance.",
    transfer: {
      setting: "At a neighborhood cafe",
      prompt:
        "A receipt models a dinner bill t plus an 18% gratuity as t + 0.18t. Which equivalent form calculates the final amount in one multiplication?",
      choices: ["0.82t", "1.18t", "18t"],
      correct: 1,
    },
    show: {
      prompt:
        "A bike shop discounts a helmet priced at h dollars by 30% and then applies 10% tax to the sale price, modeled by 1.10(0.70h). When simplified to 0.77h, what single net change from the initial price does 0.77h reveal?",
      choices: [
        "A 20% reduction below the starting price",
        "A 77% discount off the starting price",
        "A 23% net reduction below the starting price",
      ],
      correct: 2,
      rubric: {
        what: "rewriting algebraic expressions into equivalent forms to interpret structure in context",
        notYet:
          "Treats the percent change decimal as the final multiplier or adds separate percent steps without combining like terms.",
        partly:
          "Combines single-step forms such as a + 0.12a = 1.12a, yet needs prompting to explain what chained or geometric rewrites reveal.",
        yes: "Rewrites expressions accurately into equivalent forms and articulates the exact quantity relationship highlighted by each form.",
      },
    },
  },

  "ccss.math.7.ee.b.3": {
    materials:
      "fraction-decimal-percent reference charts, number lines, estimation check cards, and four-function calculators for verification",
    teach:
      "Multi-step problems often mix fractions, decimals, percents, and negative numbers, so choosing a single convenient form keeps every step clean. Suppose a technician earns $24.50 per hour, receives a 10% raise, and works 4 1/2 hours. Convert 4 1/2 to 4.5, compute the new wage $24.50 × 1.10 = $26.95, and multiply 26.95 × 4.5 = $121.275 (rounding to $121.28). Always run a quick mental estimate—here $27 × 4.5 = $121.50—to verify the decimal point and sign before locking in an answer.",
    guided: {
      prompt:
        "A plumber cuts three equal sections of copper tubing, each 1 3/4 feet long, from an 8.5-foot pipe. How many feet of pipe remain?",
      choices: ["6.75 feet", "2.75 feet", "3.25 feet"],
      correct: 2,
      hint: "Convert 1 3/4 to 1.75, multiply by 3 to find total tubing cut, and subtract from 8.5.",
    },
    practice: {
      prompt:
        "A pastry chef buys 2 1/2 pounds of sliced almonds at $6.40 per pound and applies a 15% discount coupon to the almond subtotal. What is the discounted total?",
      choices: ["$13.60", "$14.40", "$18.40"],
      correct: 0,
    },
    sort: {
      prompt:
        "Match each mixed-form expression on the left to its exact decimal value on the right.",
      pairs: [
        ["3/8 written as a decimal", "0.375"],
        ["20% of 45.5", "9.1"],
        ["2 3/5 written as a decimal", "2.6"],
        ["-1.25 + 3/4", "-0.5"],
      ],
    },
    check: {
      prompt:
        "A canyon trail begins at -12.5 meters relative to a ranger station, climbs 18 3/4 meters to a ridge, and then descends 4.5 meters to a campsite. What is the campsite's elevation relative to the station?",
      choices: ["+10.75 meters", "+1.75 meters", "-1.75 meters"],
      correct: 1,
    },
    reteach:
      "Before calculating a long problem, scan all numbers and convert them into the friendliest shared form—usually decimals when money or percents appear, or common fractions when repeating decimals like 1/3 show up. Break the story into numbered micro-steps with units written beside each intermediate answer. Finish by rounding every input to a friendly benchmark and checking whether your exact result sits in the right ballpark with the right positive or negative sign.",
    transfer: {
      setting: "In a school print shop",
      prompt:
        "A newsletter page is 11.5 inches wide with a 3/4-inch margin on both the left and right edges. The remaining printable space is divided into 2 equal columns. How wide is each column?",
      choices: ["5.375 inches", "4.25 inches", "5 inches"],
      correct: 2,
    },
    show: {
      prompt:
        "A cross-country runner logs 16 miles in Week 1, raises that total by 25% in Week 2, and then trims Week 2's total by 1/4 during recovery Week 3. How many miles does the runner cover in Week 3?",
      choices: ["15 miles", "16 miles", "19.75 miles"],
      correct: 0,
      rubric: {
        what: "solving multi-step problems with rational numbers in mixed forms and checking reasonableness with estimation",
        notYet:
          "Combines fractions, decimals, and percents without converting to compatible forms or assumes successive percent increases and decreases cancel.",
        partly:
          "Converts between forms accurately on isolated steps, yet drops a step or misplaces a sign in chained calculations.",
        yes: "Converts strategically among fractions, decimals, and percents, executes multi-step signed calculations accurately, and verifies results by estimating.",
      },
    },
  },

  "ccss.math.7.ee.b.4a": {
    materials:
      "tape-diagram strips, two-step balance mats, algebraic-versus-arithmetic comparison cards, and dry-erase boards",
    teach:
      "Real-world totals built from a repeating rate and a fixed fee translate cleanly into two-step equations of the forms px + q = r or p(x + q) = r. Suppose a robotics club rents a workshop for $45 plus $12.50 per kit and spends $195 total: write 12.5k + 45 = 195, subtract 45 to get 12.5k = 150, and divide by 12.5 to find k = 12 kits. Notice this mirrors the arithmetic sequence (195 - 45) ÷ 12.5 = 12—the exact same inverse operations. For grouped forms like 3(x + 4) = 27, dividing both sides by 3 first gives x + 4 = 9, leading straight to x = 5.",
    guided: {
      prompt:
        "A music service charges a $14 setup fee plus $8.50 per month. If Devon spent $82 in all, which equation models the number of months m, and what is m?",
      choices: [
        "14m + 8.5 = 82, giving m = 5.25",
        "8.5(m + 14) = 82, giving m = 4",
        "8.5m + 14 = 82, giving m = 8",
      ],
      correct: 2,
      hint: "Attach the variable m to the monthly rate $8.50, add the one-time $14 fee, then subtract 14 before dividing by 8.5.",
    },
    practice: {
      prompt:
        "Solve the grouped two-step equation 4(n - 3.5) = 22 for the variable n.",
      choices: ["n = 2", "n = 9", "n = 6.375"],
      correct: 1,
    },
    sort: {
      prompt:
        "Match each two-step linear equation on the left to the exact value of x that balances both sides.",
      pairs: [
        ["3x + 7 = 28", "x = 7"],
        ["5(x - 2) = 35", "x = 9"],
        ["-2x + 11 = 3", "x = 4"],
        ["(1/2)x - 6 = 4", "x = 20"],
      ],
    },
    check: {
      prompt:
        "Four friends split a cabin rental equally, and each person also buys a $15 park pass, making their combined cost $260. Using 4(c + 15) = 260, what is one person's cabin share c?",
      choices: ["c = $50", "c = $61.25", "c = $80"],
      correct: 0,
    },
    reteach:
      "Draw a tape diagram to compare the two structures: for px + q = r, sketch p equal boxes labeled x plus one extra box labeled q spanning total r; remove the extra box q first, then split what remains into p equal shares. For p(x + q) = r, sketch p identical bundled boxes each holding (x + q) spanning total r; divide the total r into p equal bundles first, then take away q from one bundle. Always plug your answer back into the original story to confirm every dollar or unit matches.",
    transfer: {
      setting: "Planning a class banquet",
      prompt:
        "A caterer charges a $120 setup fee plus $9.75 per guest, and the class treasury has $432 budgeted. How many guests can the class invite?",
      choices: ["44 guests", "56 guests", "32 guests"],
      correct: 2,
    },
    show: {
      prompt:
        "A rectangular community plot has length 14 meters, width w + 2.5 meters, and perimeter 45 meters. Solve 2(14) + 2(w + 2.5) = 45 to determine w.",
      choices: ["w = 8.5 meters", "w = 6 meters", "w = 11 meters"],
      correct: 1,
      rubric: {
        what: "writing and solving two-step linear equations of the forms px + q = r and p(x + q) = r from real situations",
        notYet:
          "Attaches the variable to the constant fee or divides by the coefficient before isolating the variable term.",
        partly:
          "Solves standard px + q = r equations accurately, yet needs support setting up or unwrapping grouped p(x + q) = r equations.",
        yes: "Constructs accurate two-step equations from verbal contexts, solves both standard and grouped forms fluently, and verifies solutions.",
      },
    },
  },

  "ccss.math.7.ee.b.4b": {
    materials:
      "number-line graphing strips, open-and-closed dot counters, inequality constraint cards, and dry-erase boards",
    teach:
      "Two-step inequalities model real-world limits such as budgets ('at most', <=) or fundraising targets ('more than', >). Suppose an organizer has $250 to spend on $15 posters after paying $40 for mounting supplies: 15p + 40 <= 250 gives 15p <= 210, so p <= 14. On a number line, plot a closed circle at 14 (since 14 is included) and shade left; in context, up to 14 whole posters fit the budget. Watch the critical sign-flip rule: multiplying or dividing both sides by a negative number reverses the inequality symbol—for instance, -3x + 6 > 18 gives -3x > 12, so x < -4.",
    guided: {
      prompt:
        "A rideshare charges a $3.50 base fare plus $2.25 per mile, and Lena can spend at most $21.50. Which inequality and solution give the miles m she can ride?",
      choices: [
        "2.25m + 3.50 <= 21.50, so m <= 8",
        "2.25m + 3.50 <= 21.50, so m >= 8",
        "3.50m + 2.25 <= 21.50, so m <= 5.5",
      ],
      correct: 0,
      hint: "'At most' translates to <=; subtract 3.50 from both sides before dividing by positive 2.25.",
    },
    practice: {
      prompt:
        "Solve the inequality -4x + 9 > 29 and select the matching number-line graph description.",
      choices: [
        "x > -5; open circle at -5 shaded right",
        "x <= -5; closed circle at -5 shaded left",
        "x < -5; open circle at -5 shaded left",
      ],
      correct: 2,
    },
    sort: {
      prompt:
        "Match each inequality solution set on the left to its exact number-line graph description on the right.",
      pairs: [
        ["x > 6", "Open circle at 6, shaded right"],
        ["x <= 6", "Closed circle at 6, shaded left"],
        ["x >= -3", "Closed circle at -3, shaded right"],
        ["x < -3", "Open circle at -3, shaded left"],
      ],
    },
    check: {
      prompt:
        "A sales rep earns $180 weekly base pay plus $12 per phone sold and wants to exceed $360 this week. Solving 12s + 180 > 360 gives s > 15. What is the smallest whole number of phones she must sell?",
      choices: ["15 phones", "16 phones", "14 phones"],
      correct: 1,
    },
    reteach:
      "Test why dividing by a negative flips an inequality using plain numbers: 2 < 5 is true, yet multiplying both sides by -1 turns them into -2 and -5, where -2 > -5 because -2 sits farther right on the number line! After solving any inequality, pick one test number from your shaded region (like 0 when available) and substitute it into the ORIGINAL inequality. If the test value makes the original statement true, your shading direction is locked in.",
    transfer: {
      setting: "Loading a cargo elevator",
      prompt:
        "A freight elevator carries at most 1,200 pounds. With a 165-pound operator inside, how many 45-pound crates can ride safely at once?",
      choices: ["23 crates", "22 crates", "26 crates"],
      correct: 0,
    },
    show: {
      prompt:
        "A school print card holds $20 and deducts $0.40 per color sheet. To keep at least $6 on the card, solve 20 - 0.40c >= 6 to describe the allowed sheet counts c.",
      choices: ["c >= 35 sheets", "c <= 50 sheets", "c <= 35 sheets"],
      correct: 2,
      rubric: {
        what: "writing, solving, graphing, and interpreting two-step inequalities from real-world constraints",
        notYet:
          "Keeps the inequality symbol unchanged after dividing by a negative number or confuses strict inequalities with inclusive bounds.",
        partly:
          "Solves positive-coefficient inequalities accurately, yet slips on negative-coefficient reversals or interpreting strict whole-number limits.",
        yes: "Translates constraints accurately, reverses symbols properly when dividing by negatives, graphs solution sets cleanly, and interprets limits in context.",
      },
    },
  },

  // =========================================================================
  // GEOMETRY (6 skills)
  // =========================================================================

  "ccss.math.7.g.a.1": {
    materials:
      "metric and inch rulers, grid-paper blueprint sheets, scale-factor reference strips, and dry-erase boards",
    teach:
      "A scale drawing keeps every angle unchanged and multiplies every linear dimension by one constant scale factor. On a blueprint with scale 1 cm : 4 m, a room drawn 5 cm by 3 cm has actual dimensions 20 m by 12 m and an actual area of 20 × 12 = 240 square meters. Notice that the drawing area is 15 square centimeters, and 15 × 4^2 = 15 × 16 = 240 because area scales by the SQUARE of the linear scale factor. To redraw that same 20 m wall at a new scale of 1 cm : 5 m, divide the actual length by the new scale: 20 ÷ 5 = 4 cm.",
    guided: {
      prompt:
        "On a regional trail map with scale 2 inches : 5 miles, a cycling loop measures 6 inches long. What is the actual length of the loop?",
      choices: ["12 miles", "15 miles", "30 miles"],
      correct: 1,
      hint: "Find how many 2-inch segments fit into 6 inches, or find the unit scale of 2.5 miles per 1 inch, then multiply.",
    },
    practice: {
      prompt:
        "An architectural floor plan uses the scale 1 cm : 3 m, and a rectangular library measures 6 cm by 4 cm on the plan. What is the actual floor area of the library?",
      choices: ["216 square meters", "72 square meters", "144 square meters"],
      correct: 0,
    },
    sort: {
      prompt:
        "A 24-foot classroom wall is redrawn at four different scales. Match each drawing scale to the length of the wall on paper.",
      pairs: [
        ["1 inch : 4 feet", "6 inches"],
        ["1 inch : 6 feet", "4 inches"],
        ["1 inch : 3 feet", "8 inches"],
        ["1 inch : 8 feet", "3 inches"],
      ],
    },
    check: {
      prompt:
        "A courtyard measures 8 cm long on a drawing with scale 1 cm : 5 m. If an architect redraws the same courtyard at a scale of 1 cm : 4 m, how long is the courtyard in the new drawing?",
      choices: ["6.4 cm", "9 cm", "10 cm"],
      correct: 2,
    },
    reteach:
      "Always convert lengths to actual sizes BEFORE computing actual area, and draw a quick sketch showing both width and length being multiplied. If each side of a 1 cm by 1 cm grid square represents 3 m by 3 m in real life, one grid square holds 3 × 3 = 9 actual square meters—never just 3! When changing from one scale drawing to a second scale drawing, treat the actual real-world size as the bridge: multiply by the first scale to reach actual size, then divide by the second scale to draw the new plan.",
    transfer: {
      setting: "Designing a stage set",
      prompt:
        "On a theater blueprint with scale 1 inch : 6 feet, a triangular painted backdrop has base 4 inches and height 3 inches. What is the actual area of the backdrop?",
      choices: ["36 square feet", "216 square feet", "432 square feet"],
      correct: 1,
    },
    show: {
      prompt:
        "A community pool plan uses scale 1 cm : 2.5 m and depicts the pool as a 10 cm by 6 cm rectangle. What are the pool's dimensions on a new diagram drawn at scale 1 cm : 5 m?",
      choices: ["5 cm by 3 cm", "20 cm by 12 cm", "7.5 cm by 3.5 cm"],
      correct: 0,
      rubric: {
        what: "computing actual lengths and areas from scale drawings and reproducing figures at different scales",
        notYet:
          "Multiplies drawing area by the linear scale factor instead of scaling both dimensions or reverses the direction when rescaling.",
        partly:
          "Finds actual linear measurements accurately, yet slips on squared area scaling or converting between two different scales.",
        yes: "Computes actual lengths and areas accurately and reproduces scale drawings cleanly at a new scale.",
      },
    },
  },

  "ccss.math.7.g.a.2": {
    materials:
      "hinged straw-and-fastener side strips, protractors, metric rulers, and triangle-condition sorting cards",
    teach:
      "Given side and angle measurements can lock in exactly one unique triangle, allow infinitely many triangles, or make no triangle at all. By the Triangle Inequality Theorem, three side lengths form a triangle if and only if the two shorter sides add up to STRICTLY MORE than the longest side: 5 cm, 7 cm, and 11 cm work (5 + 7 = 12 > 11) and lock into one unique triangle, while 4 cm, 5 cm, and 9 cm lie flat (4 + 5 = 9) and form no triangle. Three angle measures form a triangle only if their sum equals 180°, and when they do (like 40°, 60°, and 80°), scaling produces infinitely many similar triangles.",
    guided: {
      prompt:
        "Can three metal rods measuring 6 cm, 8 cm, and 15 cm be joined end to end to build a triangle?",
      choices: [
        "No triangle, because 6 + 8 is less than 15",
        "One unique triangle, because three side lengths are given",
        "Infinitely many triangles, because no angles are fixed",
      ],
      correct: 0,
      hint: "Add the two shorter side lengths together and compare their sum to the longest side of 15 cm.",
    },
    practice: {
      prompt:
        "How many distinct non-congruent triangles can be drawn with interior angle measures of 50°, 60°, and 70°?",
      choices: [
        "Exactly one unique triangle",
        "Infinitely many triangles of different sizes",
        "No triangle at all",
      ],
      correct: 1,
    },
    sort: {
      prompt:
        "Match each set of geometric conditions on the left to the number of triangles it determines on the right.",
      pairs: [
        ["Sides 7 cm, 9 cm, and 12 cm", "Exactly one triangle"],
        ["Sides 3 cm, 5 cm, and 8 cm", "No triangle"],
        ["Angles 45°, 65°, and 70°", "Infinitely many triangles"],
        ["Angles 50°, 60°, and 80°", "No triangle"],
      ],
    },
    check: {
      prompt:
        "Two beams of a triangular wooden truss measure 9 inches and 14 inches. Which measurement could be the length of the third beam?",
      choices: ["4 inches", "23 inches", "18 inches"],
      correct: 2,
    },
    reteach:
      "Test three side lengths physically by laying the longest strip flat on a table and attaching the two shorter strips to its ends like swinging doors. If the two doors cannot reach each other—or barely touch straight across the bottom—no triangle rises off the table; only when their combined reach beats the base do they meet above it at one locked vertex. For angles, check the 180° sum first, and remember that knowing only angles sets the shape (like zooming a photo in and out) without pinning down the size.",
    transfer: {
      setting: "In a drafting studio",
      prompt:
        "A mechanical blueprint specifies two edges of 10 cm and 12 cm meeting at a 45° included angle between them. How many unique triangles fit these specifications?",
      choices: [
        "Exactly one unique triangle",
        "Infinitely many triangles of different sizes",
        "No triangle because the angle is under 60 degrees",
      ],
      correct: 0,
    },
    show: {
      prompt:
        "A construction plan fixes a 6 cm base segment between a 40° angle on its left endpoint and a 75° angle on its right endpoint. Which statement accurately describes the resulting triangle?",
      choices: [
        "Infinitely many triangles, since only one side length is specified",
        "Exactly one unique triangle, forcing the third angle to be 65 degrees",
        "No triangle, because 40° + 75° does not reach 180 degrees",
      ],
      correct: 1,
      rubric: {
        what: "determining whether given side and angle conditions produce a unique triangle, many triangles, or no triangle",
        notYet:
          "Accepts side triples where the two shorter lengths sum to or fall short of the longest side, or treats three angles summing to 180° as unique.",
        partly:
          "Applies the triangle inequality and 180° angle sum separately, yet needs support distinguishing unique SAS/ASA conditions from flexible AAA conditions.",
        yes: "Tests side and angle conditions accurately and justifies whether a specification forces one triangle, infinitely many triangles, or none.",
      },
    },
  },

  "ccss.math.7.g.a.3": {
    materials:
      "modeling-clay prisms and pyramids, dental-floss slicing wires, transparent 3-D shells, and cross-section cards",
    teach:
      "A cross-section is the flat 2-D polygon exposed when a straight plane slices cleanly through a 3-D solid. Slicing a right rectangular prism parallel to its base produces a rectangle congruent to the base, and slicing perpendicular to its base also reveals a rectangle. Slicing a right square pyramid works differently because its four triangular faces taper toward the apex: a horizontal slice parallel to the square base exposes a smaller square, whereas a vertical slice straight down through the apex perpendicular to the base exposes an isosceles triangle.",
    guided: {
      prompt:
        "A right rectangular prism is cut by a flat plane parallel to its rectangular base. What 2-D cross-section is exposed?",
      choices: [
        "A triangle",
        "A rectangle congruent to the base",
        "A trapezoid",
      ],
      correct: 1,
      hint: "Because the vertical edges of a right prism never taper, any horizontal cut matches the base's exact shape and size.",
    },
    practice: {
      prompt:
        "A right square pyramid is sliced horizontally, parallel to its square base, halfway between the base and the top apex. What flat 2-D figure appears on the cut face?",
      choices: [
        "A triangle sharing the pyramid's height",
        "A square congruent to the bottom base",
        "A square smaller than the bottom base",
      ],
      correct: 2,
    },
    sort: {
      prompt:
        "Match each straight-plane cut of a 3-D solid on the left to the 2-D cross-section formed on the right.",
      pairs: [
        ["Vertical slice through the apex of a right square pyramid", "Triangle"],
        ["Horizontal slice parallel to a rectangular prism's base", "Rectangle"],
        ["Vertical slice of a square pyramid parallel to a base edge, missing the apex", "Trapezoid"],
        ["Horizontal slice parallel to a right square pyramid's base", "Smaller square"],
      ],
    },
    check: {
      prompt:
        "A right rectangular pyramid is sliced straight down perpendicular to its base, passing through the apex and cutting opposite edges of the rectangular base. What cross-section appears?",
      choices: ["An isosceles triangle", "A rectangle", "A regular pentagon"],
      correct: 0,
    },
    reteach:
      "Count how many flat faces of the 3-D solid your slicing plane cuts through—each intersected face contributes one straight edge to the 2-D cross-section! In a rectangular prism, slicing straight across four parallel side faces always gives a 4-sided rectangle. In a square pyramid, a vertical slice through the apex hits the base plus two opposite sloped faces (3 edges → triangle), whereas sliding that same vertical cut off-center misses the apex and hits the base plus three sloped faces (4 edges, with top and bottom edges parallel → trapezoid).",
    transfer: {
      setting: "In a culinary arts lab",
      prompt:
        "A chef cuts a rectangular block of tofu diagonally from one top edge straight to the opposite bottom edge, staying parallel to the front-to-back edges. What flat shape is the cut surface?",
      choices: ["A triangle", "A rectangle", "A hexagon"],
      correct: 1,
    },
    show: {
      prompt:
        "A flat vertical plane slices a right square pyramid perpendicular to the base and parallel to one base edge, offset to the side so it misses the apex. What 2-D cross-section does the cut reveal?",
      choices: ["A square", "A triangle", "A trapezoid"],
      correct: 2,
      rubric: {
        what: "identifying 2-D cross-sections produced by plane slices of right rectangular prisms and right rectangular pyramids",
        notYet:
          "Names a 3-D solid instead of a 2-D cross-section or assumes every vertical cut of a pyramid produces a triangle.",
        partly:
          "Identifies base-parallel slices accurately, yet needs visual support predicting off-center or angled slices of prisms and pyramids.",
        yes: "Accurately predicts and justifies the 2-D cross-sections created by parallel, perpendicular, and diagonal slices of prisms and pyramids.",
      },
    },
  },

  "ccss.math.7.g.b.4": {
    materials:
      "circular lids, string and centimeter rulers, paper sector-wedge cutouts for area rearrangement, and formula anchor cards",
    teach:
      "Every circle obeys two connected formulas built on pi (π ≈ 3.14 or 22/7): circumference C = πd = 2πr measures the distance around, and area A = πr^2 measures the interior space. To see why area equals πr^2, slice a circle into many equal pie wedges and interlock them alternating up and down to form a near-rectangle: its height is the radius r, and its base uses half the outer rim (1/2 × 2πr = πr), so Area = (πr) × r = πr^2. For a circle of diameter 10 cm, r = 5 cm, giving C = 10π ≈ 31.4 cm and A = 25π ≈ 78.5 cm^2.",
    guided: {
      prompt:
        "A circular courtyard fountain has a radius of 6 meters. Using π ≈ 3.14, what is its circumference?",
      choices: ["18.84 meters", "113.04 meters", "37.68 meters"],
      correct: 2,
      hint: "Double the radius 6 meters to get the diameter 12 meters, then multiply 12 by 3.14.",
    },
    practice: {
      prompt:
        "A round flatbread pizza has a diameter of 14 inches. Using π ≈ 22/7, what is the area of the pizza?",
      choices: ["154 square inches", "44 square inches", "616 square inches"],
      correct: 0,
    },
    sort: {
      prompt:
        "Match each circle description on the left to its exact circumference or area in terms of π on the right.",
      pairs: [
        ["Circumference when diameter is 12 cm", "12π cm"],
        ["Area when radius is 6 cm", "36π cm^2"],
        ["Circumference when radius is 9 cm", "18π cm"],
        ["Area when diameter is 10 cm", "25π cm^2"],
      ],
    },
    check: {
      prompt:
        "When a circle of radius r is sliced into many equal wedges and rearranged into an approximate rectangle, what are the base and height of that rectangle?",
      choices: [
        "Base 2πr and height r",
        "Base πr and height r",
        "Base πr and height 2r",
      ],
      correct: 1,
    },
    reteach:
      "Always check first whether a problem gives the RADIUS (center to edge) or the DIAMETER (edge through center to edge), and write both r = ___ and d = ___ before touching a formula. Keep the two formulas separated by their units: circumference is a 1-D length using r to the first power (2πr), while area is 2-D square units using r squared (πr^2). Remember that 6^2 means 6 × 6 = 36—never 6 × 2 = 12.",
    transfer: {
      setting: "Landscaping a civic plaza",
      prompt:
        "A circular flower bed has a stone border circumference of 62.8 feet. Using π ≈ 3.14, what is the area of soil inside the bed?",
      choices: ["125.6 square feet", "1,256 square feet", "314 square feet"],
      correct: 2,
    },
    show: {
      prompt:
        "A circular wall clock face has a diameter of 16 cm. Using π ≈ 3.14, calculate both its circumference and its area.",
      choices: [
        "Circumference 50.24 cm and area 200.96 cm^2",
        "Circumference 25.12 cm and area 200.96 cm^2",
        "Circumference 50.24 cm and area 803.84 cm^2",
      ],
      correct: 0,
      rubric: {
        what: "applying circumference and area formulas for circles and explaining their informal geometric relationship",
        notYet:
          "Substitutes the diameter directly for the radius in A = πr^2 or computes 2r instead of r^2 when squaring.",
        partly:
          "Computes circumference and area when given the radius directly, yet slips when starting from diameter or working backward from circumference.",
        yes: "Distinguishes radius from diameter cleanly, computes exact and approximate circumference and area accurately, and connects A = πr^2 to circumference.",
      },
    },
  },

  "ccss.math.7.g.b.5": {
    materials:
      "transparent protractors, intersecting-line hinged sticks, angle-relationship equation cards, and dry-erase boards",
    teach:
      "Special angle relationships let you write and solve algebraic equations for unknown measures without measuring every corner by hand. Complementary angles sum to 90°, supplementary angles sum to 180°, and vertical angles opposite each other at an intersection are always congruent. For example, if two supplementary angles measure (3x + 12)° and 63°, write 3x + 12 + 63 = 180, simplify to 3x + 75 = 180, subtract 75 to get 3x = 105, and divide by 3 to find x = 35 (giving a 117° angle alongside 63°).",
    guided: {
      prompt:
        "Two complementary angles measure (2x + 14)° and 36°. Write and solve an equation to find the value of x.",
      choices: ["x = 65", "x = 25", "x = 20"],
      correct: 2,
      hint: "Complementary angles add up to 90°, so set 2x + 14 + 36 equal to 90 before solving.",
    },
    practice: {
      prompt:
        "Two straight roads intersect so that a pair of vertical angles measure (4x - 8)° and 68°. What is the value of x?",
      choices: ["x = 15", "x = 19", "x = 30"],
      correct: 1,
    },
    sort: {
      prompt:
        "Match each geometric angle diagram description on the left to the equation that solves for x on the right.",
      pairs: [
        ["Adjacent angles forming a straight line: (5x)° and 55°", "5x + 55 = 180"],
        ["Two complementary angles: (x + 18)° and 27°", "x + 18 + 27 = 90"],
        ["Vertical angles at an intersection: (3x - 9)° and 72°", "3x - 9 = 72"],
        ["Adjacent angles splitting a 115° angle: (2x)° and 41°", "2x + 41 = 115"],
      ],
    },
    check: {
      prompt:
        "Two adjacent angles lie along a straight line (180°) and measure (2x + 10)° and (3x + 20)°. What is the measure of the LARGER angle?",
      choices: ["110 degrees", "30 degrees", "70 degrees"],
      correct: 0,
    },
    reteach:
      "Use two quick visual anchors before writing your equation: the letter C in Complementary turns into the corner of a 90° box, and the letter S in Supplementary turns into the 180° straight line. Vertical angles form an X across the vertex like opposite scissor blades, so set them EQUAL instead of adding them. Always re-read the final question to see whether it asks for the variable x alone or for the actual angle measure after plugging x back in.",
    transfer: {
      setting: "Framing a roof truss",
      prompt:
        "A diagonal brace meets a straight horizontal beam, creating two adjacent supplementary angles of (4n + 5)° and (n + 25)°. What is the measure of the smaller angle?",
      choices: ["125 degrees", "30 degrees", "55 degrees"],
      correct: 2,
    },
    show: {
      prompt:
        "Three adjacent rays split a straight 180° angle into measures of 42°, (2k - 6)°, and (3k + 14)°. Solve for k.",
      choices: ["k = 20", "k = 26", "k = 36"],
      correct: 1,
      rubric: {
        what: "writing and solving equations for unknown angles using complementary, supplementary, vertical, and adjacent angle facts",
        notYet:
          "Sets supplementary angles equal to 90°, sets vertical angles equal to 180°, or stops at x when asked for an angle measure.",
        partly:
          "Identifies angle relationships accurately on single-variable diagrams, yet slips when combining multiple algebraic terms or substituting back.",
        yes: "Selects the correct angle relationship, solves multi-step equations accurately, and computes both variables and actual angle measures.",
      },
    },
  },

  "ccss.math.7.g.b.6": {
    materials:
      "foldable prism nets, centimeter cubes, composite-polygon grid sheets, and face-inventory checklists",
    teach:
      "For any right prism, volume measures 3-D interior capacity using V = B × h (base area times prism height), while surface area measures the 2-D sum of every exposed outer face. Consider a right triangular prism whose triangular end has base 6 cm, triangle height 4 cm, side lengths 5 cm, 5 cm, and 6 cm, and prism length 10 cm. Its base area is B = (1/2)(6)(4) = 12 cm^2, so volume is 12 × 10 = 120 cm^3. Its surface area combines the two triangular bases (2 × 12 = 24 cm^2) with the three rectangular sides ((5 + 5 + 6) × 10 = 160 cm^2), totaling 184 cm^2.",
    guided: {
      prompt:
        "A right triangular prism has a right-triangle base with legs 6 cm and 8 cm and a prism length of 12 cm. What is its volume?",
      choices: [
        "288 cubic centimeters",
        "576 cubic centimeters",
        "144 cubic centimeters",
      ],
      correct: 0,
      hint: "Compute the triangular base area B = (1/2)(6)(8) first, then multiply B by the 12 cm prism length.",
    },
    practice: {
      prompt:
        "A shipping carton is a right rectangular prism measuring 10 inches long, 6 inches wide, and 4 inches tall. What is its total surface area?",
      choices: [
        "240 square inches",
        "124 square inches",
        "248 square inches",
      ],
      correct: 2,
    },
    sort: {
      prompt:
        "Match each 2-D or 3-D geometric calculation on the left to its exact numerical measure on the right.",
      pairs: [
        ["Cube with 5 cm edges — total surface area", "150 cm^2"],
        ["Cube with 5 cm edges — volume", "125 cm^3"],
        ["Trapezoid with bases 7 cm and 11 cm, height 6 cm — area", "54 cm^2"],
        ["Rectangular prism 8 cm by 3 cm by 5 cm — volume", "120 cm^3"],
      ],
    },
    check: {
      prompt:
        "An L-shaped stone patio consists of a 12 m by 5 m rectangle joined seamlessly along one edge to a 4 m by 4 m square. What is the patio's total area?",
      choices: ["64 square meters", "76 square meters", "92 square meters"],
      correct: 1,
    },
    reteach:
      "Unfold any prism into a flat net and list every face in a quick face inventory—for example, 'top, bottom, front, back, left, right' for a closed box, or omit 'top' if a bin has no lid! That habit prevents missing half the faces or accidentally computing volume when a problem asks how much material covers the outside. Remember that the base of a triangular prism is ALWAYS the triangle—even when the prism rests flat on a rectangular side.",
    transfer: {
      setting: "Building a camping tent",
      prompt:
        "A right triangular prism tent has triangular ends with base 8 ft, height 3 ft, and sloped sides of 5 ft each, plus a length of 9 ft. Including the rectangular floor, what is the tent's total surface area?",
      choices: ["186 square feet", "108 square feet", "162 square feet"],
      correct: 0,
    },
    show: {
      prompt:
        "A rectangular plastic storage bin has an open top (no lid) and measures 15 inches long, 8 inches wide, and 6 inches high. How many square inches of plastic make up its bottom and four walls?",
      choices: [
        "516 square inches",
        "720 square inches",
        "396 square inches",
      ],
      correct: 2,
      rubric: {
        what: "solving real-world problems involving area of composite polygons and volume and surface area of cubes and right prisms",
        notYet:
          "Confuses surface area with volume, omits the factor of 1/2 in triangular areas, or includes missing faces on open containers.",
        partly:
          "Calculates volumes of rectangular prisms accurately, yet needs support tracking every outer face in triangular prisms or open-top figures.",
        yes: "Decomposes 2-D and 3-D figures cleanly, selects appropriate formulas with exact units, and solves area, surface area, and volume problems accurately.",
      },
    },
  },

  // =========================================================================
  // THE NUMBER SYSTEM (9 skills)
  // =========================================================================

  "ccss.math.7.ns.a.1a": {
    materials:
      "two-color integer chips, vertical elevation thermometers, accounting ledger strips, and number-line boards",
    teach:
      "Two numbers located the exact same distance from 0 on opposite sides of the number line—such as +14 and -14, or -3.75 and +3.75—are additive inverses (opposites), and their sum is always 0. In real contexts, opposites cancel whenever a gain is matched by an equal loss: depositing $18.50 and spending $18.50, climbing 240 feet and descending 240 feet, or pairing 6 positive charges (+6) with 6 negative charges (-6) yields a net change of 0.",
    guided: {
      prompt:
        "A research submersible dives 135 meters below sea level from the surface. Which vertical move brings its net elevation change back to 0 meters?",
      choices: [
        "Diving an additional 135 meters",
        "Rising 135 meters",
        "Rising 67.5 meters",
      ],
      correct: 1,
      hint: "Find the opposite direction with the exact same distance so the two changes cancel to zero.",
    },
    practice: {
      prompt:
        "Which pair of real-world transactions combines to produce a net balance change of $0?",
      choices: [
        "Depositing $42.75 into an account and writing a $42.75 check",
        "Spending $42.75 on groceries and spending $42.75 on books",
        "Earning $42.75 at work and receiving a $42.75 bonus",
      ],
      correct: 0,
    },
    sort: {
      prompt:
        "Match each signed real-world change on the left to the opposite change that cancels it to zero on the right.",
      pairs: [
        ["Temperature drops 7.5°C", "Temperature rises 7.5°C"],
        ["Hiker climbs 320 feet", "Hiker descends 320 feet"],
        ["Atom gains 3 electrons (-3)", "Atom loses 3 electrons (+3)"],
        ["Football team loses 12 yards", "Football team gains 12 yards"],
      ],
    },
    check: {
      prompt:
        "At dawn a mountain thermometer reads -8.4°F, and by noon the temperature climbs to exactly 0°F. What signed temperature change occurred?",
      choices: ["-8.4°F", "+16.8°F", "+8.4°F"],
      correct: 2,
    },
    reteach:
      "Model opposites with red (-1) and yellow (+1) counters: every red-and-yellow chip together makes a 'zero pair' that can be swept off the mat without changing the total. On a number line, draw an arrow from 0 to +9.5 and a second arrow of identical length pointing backward from +9.5 right back to 0. Whenever two actions have equal size and opposite direction, they always sum to zero.",
    transfer: {
      setting: "Managing a club treasury",
      prompt:
        "A robotics club starts a fundraiser at $0, spends $64.50 on circuit kits (-$64.50), and then sells snacks. What signed revenue returns the club's net balance to $0?",
      choices: ["-$64.50", "+$64.50", "+$129.00"],
      correct: 1,
    },
    show: {
      prompt:
        "A quadcopter lifts off a rooftop pad (0 m), climbs 18.6 meters, descends 7.2 meters, and makes one final vertical move to land back at 0 m. What is that final move?",
      choices: [
        "A descent of 11.4 meters",
        "A climb of 11.4 meters",
        "A descent of 25.8 meters",
      ],
      correct: 0,
      rubric: {
        what: "describing and modeling real-world situations in which opposite quantities combine to make zero",
        notYet:
          "Pairs two changes moving in the same direction or doubles the magnitude instead of canceling to zero.",
        partly:
          "Identifies single-step additive inverses cleanly, yet needs support finding the canceling change after two prior moves.",
        yes: "Accurately identifies and justifies additive-inverse scenarios with integers, fractions, and decimals that combine to zero.",
      },
    },
  },

  "ccss.math.7.ns.a.1b": {
    materials:
      "horizontal and vertical laminated number lines, signed-arrow cards, fraction strips, and dry-erase markers",
    teach:
      "Adding two rational numbers p + q means starting at p on a number line and moving a distance of |q|—right (or upward) when q is positive, and left (or downward) when q is negative. To compute -4.5 + 7, start at -4.5 and walk 7 units right: the first 4.5 units reach 0, and the remaining 2.5 units land on +2.5. To compute -3 1/4 + (-2 1/2), start at -3 1/4 and move 2 1/2 units farther left to reach -5 3/4. Notice the sum's sign always matches whichever addend lies farther from 0.",
    guided: {
      prompt:
        "Start at -6.5 on a horizontal number line and move in the direction of +4.25. Where do you land?",
      choices: ["-2.25", "-10.75", "+2.25"],
      correct: 0,
      hint: "Moving 4.25 units right from -6.5 brings you closer to 0 without crossing it; subtract 4.25 from 6.5 and keep the negative sign.",
    },
    practice: {
      prompt:
        "Compute the signed fraction sum -5/6 + 1/3 by tracking its movement on a number line.",
      choices: ["-7/6", "-1/2", "+1/2"],
      correct: 1,
    },
    sort: {
      prompt:
        "Match each signed addition expression on the left to its exact landing point on the number line on the right.",
      pairs: [
        ["-8 + 3.5", "-4.5"],
        ["-2.5 + (-4)", "-6.5"],
        ["-3 + 9.5", "+6.5"],
        ["1.5 + (-5)", "-3.5"],
      ],
    },
    check: {
      prompt:
        "A parking-garage elevator starts at level -2, travels down 3 levels, and then rises 7 levels. Which level does it reach?",
      choices: ["Level -2", "Level +8", "Level +2"],
      correct: 2,
    },
    reteach:
      "Split every mixed-sign addition into two clean jumps using 0 as a stepping-stone! For -4.5 + 7, jump +4.5 first to hit 0, ask how much of the +7 jump is left (7 - 4.5 = 2.5), and finish at +2.5. When both numbers share the same sign, both arrows push in the same direction, so add their sizes and keep their shared sign. When signs disagree, the two arrows pull against each other, so subtract the smaller distance from the larger and keep the larger arrow's sign.",
    transfer: {
      setting: "Tracking an arctic weather station",
      prompt:
        "At midnight a polar station logs -11.8°C. By mid-afternoon the temperature rises by 6.3°C. What is the afternoon reading?",
      choices: ["-5.5°C", "-18.1°C", "+5.5°C"],
      correct: 0,
    },
    show: {
      prompt:
        "On a vertical number line, point p sits at -3 3/4. Adding q shifts the point 5 1/4 units upward. What is the value of p + q?",
      choices: ["-9", "1 1/2", "-1 1/2"],
      correct: 1,
      rubric: {
        what: "adding rational numbers by interpreting p + q as moving a signed distance |q| from p on a number line",
        notYet:
          "Adds absolute values when signs differ or moves in the opposite direction for negative addends.",
        partly:
          "Adds signed integers accurately, yet slips on sign or crossing zero when addends are decimals or fractions.",
        yes: "Models and computes sums of signed integers, fractions, and decimals accurately on horizontal and vertical number lines.",
      },
    },
  },

  "ccss.math.7.ns.a.1c": {
    materials:
      "additive-inverse flip cards, horizontal and vertical number lines, elevation charts, and absolute-value bars",
    teach:
      "Subtracting any rational number q is identical to adding its opposite: p - q = p + (-q). For example, 4 - (-6.5) becomes 4 + 6.5 = 10.5 because taking away a debt of $6.50 raises your balance, and -3 - 5.2 becomes -3 + (-5.2) = -8.2. Moreover, the distance between any two numbers p and q on a number line is always non-negative and equals |p - q|: the gap between -7 and 4 is |-7 - 4| = |-11| = 11 units, the same as |4 - (-7)| = 11.",
    guided: {
      prompt:
        "Rewrite -9 - (-4.5) as an addition expression and find its exact value.",
      choices: [
        "-9 + (-4.5) = -13.5",
        "-9 + 4.5 = -4.5",
        "9 + (-4.5) = 4.5",
      ],
      correct: 1,
      hint: "Keep the first number -9 unchanged, change subtraction to addition, and switch -4.5 to its opposite +4.5.",
    },
    practice: {
      prompt:
        "Calculate the number-line distance between -6 1/4 and 2 3/4.",
      choices: ["3.5 units", "-9 units", "9 units"],
      correct: 2,
    },
    sort: {
      prompt:
        "Match each subtraction or distance expression on the left to its exact numerical value on the right.",
      pairs: [
        ["5 - (-8)", "+13"],
        ["-5 - 8", "-13"],
        ["-5 - (-8)", "+3"],
        ["|-12 - (-4)|", "8 units"],
      ],
    },
    check: {
      prompt:
        "Evaluate -3/4 - 5/8 by rewriting subtraction as adding the opposite with a common denominator.",
      choices: ["-1 3/8", "-1/8", "1 3/8"],
      correct: 0,
    },
    reteach:
      "Follow a three-word checkpoint whenever you see a minus sign: 'Keep, Change, Opposite'—keep the first number's sign untouched, change the subtraction sign to plus, and flip the second number to its additive inverse. Remember that distance between two points can never be negative: if one point is below 0 (at -86 m) and another is above 0 (at +414 m), you must travel 86 m just to reach 0 and 414 m more to the top, giving |414 - (-86)| = 500 m.",
    transfer: {
      setting: "Comparing valley and ridge heights",
      prompt:
        "Death Valley's Badwater Basin sits at -86 meters while a nearby desert overlook stands at +414 meters. What is the vertical distance between the two spots?",
      choices: ["328 meters", "500 meters", "-500 meters"],
      correct: 1,
    },
    show: {
      prompt:
        "Which absolute-value expression gives the distance between -14.2 and -3.7 on a number line, and what is that distance?",
      choices: [
        "|-14.2 + (-3.7)| = 17.9",
        "-14.2 - (-3.7) = -10.5",
        "|-14.2 - (-3.7)| = 10.5",
      ],
      correct: 2,
      rubric: {
        what: "rewriting rational subtraction as adding the opposite and computing distance as |p - q|",
        notYet:
          "Changes the sign of the first term during subtraction or reports a negative value for number-line distance.",
        partly:
          "Rewrites integer subtractions accurately, yet slips on double negatives with fractions/decimals or drops absolute value for distance.",
        yes: "Consistently rewrites p - q as p + (-q) across rational numbers and applies |p - q| accurately to determine distance.",
      },
    },
  },

  "ccss.math.7.ns.a.1d": {
    materials:
      "color-coded signed term cards, fraction-pairing strips, associative grouping brackets, and dry-erase boards",
    teach:
      "Once every subtraction in a long string is viewed as adding the opposite, the commutative and associative properties let you reorder and regroup terms so friendly pairs combine first. In -7.4 + 3.9 + 7.4 - 1.9, group opposites and matching tenths: (-7.4 + 7.4) + (3.9 + (-1.9)) = 0 + 2 = 2. With fractions, group terms that share a denominator before finding a giant common denominator: 3/5 - 1/4 + 7/5 - 3/4 = (3/5 + 7/5) + (-1/4 + (-3/4)) = 2 + (-1) = 1.",
    guided: {
      prompt:
        "Reorder and regroup -4.8 + 6.3 + 4.8 - 2.3 so opposites and matching tenths combine first. What is the value?",
      choices: ["+8.6", "-4", "+4"],
      correct: 2,
      hint: "Pair -4.8 with +4.8 to make 0, then combine 6.3 and -2.3.",
    },
    practice: {
      prompt:
        "Use commutative and associative grouping to evaluate 2/7 - 5/9 + 5/7 - 1/9 cleanly.",
      choices: ["1/3", "5/3", "-1/3"],
      correct: 0,
    },
    sort: {
      prompt:
        "Match each multi-term signed expression on the left to its exact simplified value on the right.",
      pairs: [
        ["-12.5 + 8.7 + 12.5", "8.7"],
        ["3/4 - 2/5 + 1/4 - 1/5", "2/5"],
        ["-6.4 - 3.6 + 15.2", "5.2"],
        ["5 1/2 - 2 1/4 - 3 1/2", "-1/4"],
      ],
    },
    check: {
      prompt:
        "Pair fractions with matching denominators to evaluate -3 5/8 + 4 1/3 - 1 3/8 + 1 2/3.",
      choices: ["-1", "+1", "+11"],
      correct: 1,
    },
    reteach:
      "Before moving any term in a string of additions and subtractions, glue the sign directly in front of each number onto that number's card so it travels with it—for instance, -6.4 - 3.6 + 15.2 becomes three movable cards: (-6.4), (-3.6), and (+15.2). Scan for three golden shortcuts: exact opposites that cancel to 0, decimals whose tenths/hundredths add to a whole number, and fractions sharing the same denominator.",
    transfer: {
      setting: "Auditing a snack-stand cash box",
      prompt:
        "Over four transactions, a student club logs -$18.25, +$27.60, +$18.25, and -$11.60. What is the net change in the cash box?",
      choices: ["-$16.00", "+$39.20", "+$16.00"],
      correct: 2,
    },
    show: {
      prompt:
        "Reorganize -9.35 + 4.8 + (-0.65) + 5.2 - 3.4 into compatible pairs to find its exact sum.",
      choices: ["-3.4", "+3.4", "-13.4"],
      correct: 0,
      rubric: {
        what: "applying commutative and associative properties strategically to add and subtract strings of rational numbers",
        notYet:
          "Detaches minus signs when reordering terms or computes rigidly left to right with arithmetic sign errors.",
        partly:
          "Pairs exact opposites cleanly, yet loses signs when regrouping mixed fractions or decimal subtractions.",
        yes: "Keeps every sign attached to its term, reorders and regroups strategic pairs cleanly, and arrives at exact rational sums.",
      },
    },
  },

  "ccss.math.7.ns.a.2a": {
    materials:
      "distributive-proof tiles, signed multiplication pattern charts, fraction cards, and dry-erase boards",
    teach:
      "The sign rules for multiplying rational numbers are not arbitrary—they are required so the distributive property stays consistent across all numbers! Because 3 + (-3) = 0, multiplying by -4 must give -4 × (3 + (-3)) = 0. Distributing yields (-4)(3) + (-4)(-3) = 0, or -12 + (-4)(-3) = 0. The only number that adds to -12 to make 0 is +12, proving (-4)(-3) = +12. Therefore, factors with the same sign have a positive product and factors with opposite signs have a negative product—extending directly to fractions and decimals such as (-2/3)(-9/4) = +3/2.",
    guided: {
      prompt:
        "To prove why (-5)(-2) = 10, start with -5 × (2 + (-2)) = 0 and distribute to write -10 + (-5)(-2) = 0. What must (-5)(-2) equal so the sum stays 0?",
      choices: [
        "-10, because both factors are negative",
        "0, because the entire sum equals zero",
        "+10, the additive inverse of -10",
      ],
      correct: 2,
      hint: "Ask which number added to -10 cancels out to 0 on the number line.",
    },
    practice: {
      prompt:
        "Multiply (-3/4) × (-8/9) and simplify the resulting fraction completely.",
      choices: ["-2/3", "2/3", "11/13"],
      correct: 1,
    },
    sort: {
      prompt:
        "Match each signed multiplication expression on the left to its exact product on the right.",
      pairs: [
        ["(-6) × 4.5", "-27"],
        ["(-3/5) × (-10)", "+6"],
        ["(-2) × (-3) × (-4)", "-24"],
        ["(-1.5) × (-8)", "+12"],
      ],
    },
    check: {
      prompt:
        "Without multiplying out the numerators and denominators, what is the sign of (-1/2) × (-2/3) × (-3/4) × (-4/5) and why?",
      choices: [
        "Positive, because four negative factors pair up into two positive products",
        "Negative, because every factor in the product carries a minus sign",
        "Negative, because multiplying proper fractions shrinks the value below zero",
      ],
      correct: 0,
    },
    reteach:
      "Watch a steady pattern step down by one each row: (-3)(2) = -6, (-3)(1) = -3, (-3)(0) = 0. Each time the second factor drops by 1, the product INCREASES by +3—so continuing one step below zero gives (-3)(-1) = +3 and (-3)(-2) = +6! For a chain of several non-zero factors, simply count the negative signs: an even number of negatives pairs off into positives, while an odd number leaves one unmatched negative.",
    transfer: {
      setting: "Monitoring a freezer test",
      prompt:
        "A lab chamber lowers a specimen's temperature at -2.4°C per minute. Relative to right now (t = 0), what was the temperature difference 5 minutes ago (t = -5)?",
      choices: [
        "-12°C colder than now",
        "+7.4°C warmer than now",
        "+12°C warmer than now",
      ],
      correct: 2,
    },
    show: {
      prompt:
        "Compute the product (-2 1/2) × 1.6 by converting to one rational form and applying the multiplication sign rule.",
      choices: ["+4", "-4", "-3.1"],
      correct: 1,
      rubric: {
        what: "multiplying signed rational numbers and justifying sign rules using properties of operations",
        notYet:
          "Treats the product of two negative numbers as negative or adds factors instead of multiplying.",
        partly:
          "Applies sign rules to two-factor integer products, yet needs support explaining why (-)(-)=+ or multiplying signed fractions and decimals.",
        yes: "Justifies multiplication sign rules via the distributive property and computes signed integer, fraction, and decimal products accurately.",
      },
    },
  },

  "ccss.math.7.ns.a.2b": {
    materials:
      "inverse-operation fact-family cards, rational fraction sign-placement strips, and dry-erase boards",
    teach:
      "Division is the inverse of multiplication, so dividing any two integers p and q (with q ≠ 0) always produces a rational number following the same sign rule: (-24) ÷ 6 = -4 because 6 × (-4) = -24, and (-24) ÷ (-6) = +4 because (-6) × 4 = -24. When a fraction is negative, its single minus sign can live in three equivalent positions: -(p/q) = (-p)/q = p/(-q)—all three represent the exact same point on the number line, whereas (-p)/(-q) simplifies to positive p/q. Dividing by 0 is always undefined because no quotient multiplied by 0 can recover a non-zero dividend.",
    guided: {
      prompt:
        "Which rational expression is NOT equivalent to -(5/8)?",
      choices: ["(-5) / (-8)", "(-5) / 8", "5 / (-8)"],
      correct: 0,
      hint: "Count the negative signs in each fraction: one negative gives a negative quotient, while two negatives give a positive quotient.",
    },
    practice: {
      prompt:
        "Evaluate the signed quotient (-63) ÷ (-9) and check your answer using multiplication.",
      choices: ["-7", "-54", "+7"],
      correct: 2,
    },
    sort: {
      prompt:
        "Match each signed division expression on the left to its exact rational quotient on the right.",
      pairs: [
        ["(-36) ÷ 8", "-4.5"],
        ["(-27) ÷ (-6)", "4.5"],
        ["15 ÷ (-4)", "-3.75"],
        ["(-3/4) ÷ (-1/2)", "1.5"],
      ],
    },
    check: {
      prompt:
        "Why is the expression (-12) ÷ 0 undefined among rational numbers?",
      choices: [
        "Negative integers cannot be divided by even digits",
        "No number multiplied by 0 can ever equal -12",
        "Zero cannot be placed in a ratio with decimals",
      ],
      correct: 1,
    },
    reteach:
      "Turn every division problem a ÷ b = ? into a missing-factor multiplication question: b × ? = a. For (-35) ÷ (-5) = ?, ask '(-5) times what equals -35?' Since (-5) × (+7) = -35, the quotient must be +7. For fraction sign placement, remember that a single negative sign can sit in front, on top, or on bottom without changing the value—just like -(3/4) = (-3)/4 = 3/(-4) = -0.75.",
    transfer: {
      setting: "Reviewing glacier melt data",
      prompt:
        "Over 6 consecutive years, a glacier's thickness changed by -21.6 meters in total. What was the mean yearly thickness change?",
      choices: [
        "-3.6 meters per year",
        "+3.6 meters per year",
        "-15.6 meters per year",
      ],
      correct: 0,
    },
    show: {
      prompt:
        "A diver descends 45 feet (-45 ft) at a steady vertical velocity of -7.5 feet per minute. Which division expression and value give the time elapsed?",
      choices: [
        "(-45) ÷ 7.5 = -6 minutes",
        "(-45) ÷ (-7.5) = -6 minutes",
        "(-45) ÷ (-7.5) = 6 minutes",
      ],
      correct: 2,
      rubric: {
        what: "dividing signed integers and rational numbers with non-zero divisors and interpreting equivalent negative-fraction forms",
        notYet:
          "Assigns a negative sign to the quotient of two negative numbers or treats (-p)/(-q) as equal to -(p/q).",
        partly:
          "Computes exact integer quotients accurately, yet needs support placing negative signs in rational fractions or dividing signed decimals.",
        yes: "Applies division sign rules accurately, identifies all equivalent forms of -(p/q), explains why division by 0 is undefined, and interprets quotients in context.",
      },
    },
  },

  "ccss.math.7.ns.a.2c": {
    materials:
      "reciprocal-pair cards, distributive split mats, signed factor strips, and dry-erase boards",
    teach:
      "Properties of operations turn messy signed products and quotients into clean, accurate mental steps. In (-0.25) × 19 × (-4), reorder and regroup to pair (-0.25) × (-4) = +1 first, leaving 1 × 19 = 19. In (-3/7) × 18 × (7/3), pair the opposite reciprocals (-3/7)(7/3) = -1 so the result drops right out as -18. And for multiplying a mixed number like (-6) × (5 1/3), distribute across the sum: (-6)(5) + (-6)(1/3) = -30 + (-2) = -32.",
    guided: {
      prompt:
        "Use the commutative and associative properties to evaluate (-0.5) × (-13) × (-2) cleanly.",
      choices: ["+13", "-13", "-26"],
      correct: 1,
      hint: "Pair (-0.5) with (-2) first to get +1, then multiply by -13.",
    },
    practice: {
      prompt:
        "Apply the distributive property to evaluate (-8) × (4 3/4) by splitting 4 3/4 into 4 + 3/4.",
      choices: ["-38", "-26", "-32.75"],
      correct: 0,
    },
    sort: {
      prompt:
        "Match each signed product or quotient on the left to its exact value found via properties of operations on the right.",
      pairs: [
        ["(-1/4) × 27 × (-4)", "+27"],
        ["(-5/6) × (-12) × (6/5)", "+12"],
        ["(-7) × (20 - 1)", "-133"],
        ["(-3.6 × 5) ÷ (-3.6)", "+5"],
      ],
    },
    check: {
      prompt:
        "Evaluate (-4/9) × (-15) × (9/4) by pairing multiplicative inverses first.",
      choices: ["-15", "-60/9", "15"],
      correct: 2,
    },
    reteach:
      "Before multiplying left to right on a long signed product, scan the whole row for 'friendly pairs' that collapse to 1, -1, or a power of 10—such as (-0.25) with (-4), (-0.5) with 2, or any fraction with its reciprocal. When multiplying a signed whole number by a mixed number like -12 × (2 3/4), rewrite the mixed number as (2 + 3/4) and distribute -12 to BOTH pieces, remembering that both pieces become negative.",
    transfer: {
      setting: "Balancing a lumber order",
      prompt:
        "A carpenter trims 2 3/4 feet off each of 12 stock boards (a change of -2 3/4 ft per board). Using 12 × (-2 - 3/4), what is the total signed length removed?",
      choices: ["-15 feet", "-33 feet", "-24.75 feet"],
      correct: 1,
    },
    show: {
      prompt:
        "Use the distributive property in reverse by factoring out -3.5 to evaluate (-3.5)(16) + (-3.5)(-6).",
      choices: ["-35", "-77", "+35"],
      correct: 0,
      rubric: {
        what: "applying commutative, associative, inverse, and distributive properties to multiply and divide rational numbers efficiently",
        notYet:
          "Distributes a negative multiplier to only the whole-number part of a mixed number or miscounts negative signs when regrouping.",
        partly:
          "Uses commutative pairing on whole numbers, yet needs support applying reciprocals or reverse distribution with signed decimals and fractions.",
        yes: "Strategically selects commutative, associative, inverse, and distributive shortcuts to compute signed rational products and quotients accurately.",
      },
    },
  },

  "ccss.math.7.ns.a.2d": {
    materials:
      "long-division place-value grids, repeating-bar notation cards, prime-factor strips, and dry-erase boards",
    teach:
      "Every rational number p/q can be converted to a decimal by dividing numerator by denominator (p ÷ q). Because dividing by q leaves only q possible remainders (0 through q - 1), long division must eventually hit remainder 0—producing a terminating decimal such as 5/8 = 0.625—or repeat an earlier remainder, locking the quotient digits into an endless repeating cycle such as 5/12 = 0.416 with the digit 6 repeating forever (written 0.416̄). In lowest terms, a fraction terminates if and only if its denominator's prime factors consist solely of 2s and 5s.",
    guided: {
      prompt:
        "Use long division to convert the fraction 7/8 into a decimal and classify its decimal behavior.",
      choices: [
        "0.875, a terminating decimal",
        "0.78, a terminating decimal",
        "0.875 with 5 repeating, a repeating decimal",
      ],
      correct: 0,
      hint: "Divide 7.000 by 8 step by step and stop once the remainder reaches 0.",
    },
    practice: {
      prompt:
        "Divide 5 by 6 using long division. Which decimal accurately represents 5/6?",
      choices: [
        "0.83 terminating",
        "0.83 with 3 repeating",
        "0.83 with 83 repeating",
      ],
      correct: 1,
    },
    sort: {
      prompt:
        "Match each fraction in simplest form on the left to its exact decimal representation on the right.",
      pairs: [
        ["3/16", "0.1875 (terminating)"],
        ["4/9", "0.4 with 4 repeating"],
        ["7/20", "0.35 (terminating)"],
        ["5/11", "0.45 with 45 repeating"],
      ],
    },
    check: {
      prompt:
        "Which fraction in lowest terms produces a repeating decimal when converted through long division?",
      choices: ["3/8", "9/25", "7/12"],
      correct: 2,
    },
    reteach:
      "Watch the REMAINDERS during long division rather than guessing from the quotient digits! Circle each remainder after subtracting: the moment a remainder hits 0, the decimal terminates cleanly. The moment a non-zero remainder matches a remainder you already circled earlier, everything between those two steps repeats forever, so place the repeating bar strictly over the digits generated after that first matching remainder.",
    transfer: {
      setting: "Reading digital caliper specs",
      prompt:
        "A machinist converts -11/15 inch into decimal format for a readout. Which decimal equals -11/15?",
      choices: [
        "-0.73 with 3 repeating",
        "-0.73 terminating",
        "-0.73 with 73 repeating",
      ],
      correct: 0,
    },
    show: {
      prompt:
        "Convert 2/11 to a decimal using long division and identify which digit block repeats.",
      choices: [
        "0.18 terminating",
        "0.18 with 18 repeating",
        "0.18 with 8 repeating",
      ],
      correct: 1,
      rubric: {
        what: "converting rational numbers to terminating or repeating decimals using long division",
        notYet:
          "Places numerator and denominator directly as decimal digits (writing 7/8 as 0.78) or divides denominator by numerator.",
        partly:
          "Converts terminating fractions accurately, yet places the repeating bar over an inaccurate digit block on mixed repeating decimals.",
        yes: "Uses long division accurately to produce exact terminating or repeating decimals and identifies repeating digit cycles reliably.",
      },
    },
  },

  "ccss.math.7.ns.a.3": {
    materials:
      "multi-step problem-solving checklists, elevation and ledger number lines, fraction-decimal mats, and dry-erase boards",
    teach:
      "Real-world problems frequently combine all four operations across positive and negative fractions and decimals. Suppose a checking account holds $45.20, processes 3 automatic charges of -$18.50 each, and then receives a +$25.00 deposit. Multiply first: 3 × (-18.50) = -55.50. Next combine left to right: 45.20 - 55.50 + 25.00 = -10.30 + 25.00 = +$14.70. Labeling units and tracking whether each intermediate step moves upward or downward keeps complex rational calculations grounded in reality.",
    guided: {
      prompt:
        "A cold-storage vault starts at 4.5°C and cools at -1.75°C per hour for 6 hours. What is the temperature after 6 hours?",
      choices: ["+6°C", "-6°C", "-15°C"],
      correct: 1,
      hint: "Multiply 6 hours by -1.75°C first to find the total temperature drop, then add that negative change to 4.5°C.",
    },
    practice: {
      prompt:
        "Four trivia teammates split a -14.4-point penalty equally, and then each teammate earns +6.25 bonus points. What is each teammate's net point change?",
      choices: ["-2.65 points", "+9.85 points", "+2.65 points"],
      correct: 2,
    },
    sort: {
      prompt:
        "Match each multi-step rational scenario on the left to its exact final value on the right.",
      pairs: [
        ["Start at -$12.50, then deposit 2 checks of $18.25 each", "+$24.00"],
        ["Start at -18 ft, rise 3 1/2 ft, then descend 4 1/4 ft", "-18.75 feet"],
        ["Divide a -$31.50 business loss equally among 7 partners", "-$4.50"],
        ["Start with 5 cups of broth and use 2/3 cup per batch for 6 batches", "1 cup"],
      ],
    },
    check: {
      prompt:
        "An ocean probe cruises at -15 1/2 meters, ascends 6 1/4 meters, and then dives twice as far as that ascent (12 1/2 meters). What is its new elevation?",
      choices: ["-21 3/4 meters", "-34 1/4 meters", "-9 1/4 meters"],
      correct: 0,
    },
    reteach:
      "Turn every word problem into a clean step-by-step ledger before calculating: write 'Start = ___', list each signed change with its operation ('Step 1: × 6', 'Step 2: + 4.5'), and convert mixed fractions to decimals (or vice versa) so every number speaks the same language. After finishing, run a direction sanity check—for instance, if a probe starts below sea level and drops farther than it rose, its final elevation MUST sit deeper (more negative) than where it started.",
    transfer: {
      setting: "Tracking daily stock changes",
      prompt:
        "Over 5 trading days, a share price changes by +$1.40, -$2.15, -$0.85, +$1.90, and -$1.30. What is the mean daily change?",
      choices: ["-$1.00 per day", "-$0.20 per day", "+$0.20 per day"],
      correct: 1,
    },
    show: {
      prompt:
        "A cabinetmaker starts with a 7 1/2-foot oak plank, trims 3/8 foot off both ends, and cuts the remaining board into 3 equal shelves. How long is each shelf?",
      choices: ["2 3/8 feet", "2 1/2 feet", "2 1/4 feet"],
      correct: 2,
      rubric: {
        what: "solving real-world and mathematical problems combining all four operations with rational numbers",
        notYet:
          "Performs operations out of sequence, omits repeated trims or shares, or misapplies signs in multi-step contexts.",
        partly:
          "Executes individual signed operations accurately, yet needs support organizing multi-step stories that mix fractions and decimals.",
        yes: "Translates multi-step contexts into accurate rational expressions, computes across all four operations cleanly, and checks sign and unit sense.",
      },
    },
  },

  // =========================================================================
  // RATIOS AND PROPORTIONAL RELATIONSHIPS (5 skills)
  // =========================================================================

  "ccss.math.7.rp.a.1": {
    materials:
      "double number lines, fraction-bar strips, complex-fraction mats, and unit-rate label cards",
    teach:
      "A unit rate expresses how much of one quantity matches exactly 1 unit of another quantity—even when both given measurements are fractions. Suppose a cyclist covers 3/4 mile in 1/6 hour. Place distance over time and divide: (3/4) ÷ (1/6) = (3/4) × (6/1) = 18/4 = 4 1/2 miles per hour. Always check the target phrase 'A per B' so quantity B sits in the denominator as the divisor, guaranteeing your answer carries the exact requested unit.",
    guided: {
      prompt:
        "A trail hiker walks 5/6 mile in 1/3 hour at a steady pace. What is the hiker's unit rate in miles per hour?",
      choices: [
        "5/18 mile per hour",
        "1 1/6 miles per hour",
        "2 1/2 miles per hour",
      ],
      correct: 2,
      hint: "Divide miles by hours: compute (5/6) ÷ (1/3) by multiplying 5/6 by the reciprocal 3/1.",
    },
    practice: {
      prompt:
        "A wide-format printer uses 3/8 ounce of cyan ink to print 1/4 of a vinyl banner. At this constant rate, how many ounces of ink are needed per full banner?",
      choices: [
        "1 1/2 ounces per banner",
        "3/32 ounce per banner",
        "2/3 ounce per banner",
      ],
      correct: 0,
    },
    sort: {
      prompt:
        "Match each fractional ratio on the left to its exact unit rate on the right.",
      pairs: [
        ["2/3 cup sugar for 1/4 batch", "2 2/3 cups per batch"],
        ["3/5 mile covered in 1/10 hour", "6 miles per hour"],
        ["1/2 pound of seed for 3/4 square yard", "2/3 pound per square yard"],
        ["1 1/4 gallons pumped in 5/8 minute", "2 gallons per minute"],
      ],
    },
    check: {
      prompt:
        "Painter A covers 1/2 wall in 2/5 hour, while Painter B covers 3/4 wall in 1/2 hour. Which painter achieves the higher constant rate in walls per hour, and what is that rate?",
      choices: [
        "Painter A at 1.25 walls per hour",
        "Painter B at 1.5 walls per hour",
        "Painter A at 1.6 walls per hour",
      ],
      correct: 1,
    },
    reteach:
      "Draw a double number line to verify fractional unit rates visually before multiplying by reciprocals! If a hiker walks 5/6 mile in 1/3 hour, mark 1/3 hour on the bottom line and 5/6 mile right above it. Since three thirds make 1 whole hour, step forward three equal jumps on both lines: 3 × (1/3) = 1 hour aligns with 3 × (5/6) = 15/6 = 2 1/2 miles—matching the division rule exactly.",
    transfer: {
      setting: "Mixing mortar on a job site",
      prompt:
        "A mason blends 2 1/4 buckets of sand with 3/4 bucket of cement. What is the unit rate in buckets of sand per bucket of cement?",
      choices: [
        "1 1/2 buckets of sand per bucket of cement",
        "1/3 bucket of sand per bucket of cement",
        "3 buckets of sand per bucket of cement",
      ],
      correct: 2,
    },
    show: {
      prompt:
        "A garden valve drips 5/12 liter of water every 5/6 hour. Calculate the leak rate in liters per hour.",
      choices: [
        "1/2 liter per hour",
        "2 liters per hour",
        "25/72 liter per hour",
      ],
      correct: 0,
      rubric: {
        what: "computing unit rates associated with ratios of fractions in like or different units",
        notYet:
          "Multiplies the two fractions directly instead of dividing or inverts the numerator fraction rather than the divisor.",
        partly:
          "Computes unit rates with unit-fraction divisors cleanly, yet slips on non-unit fractions or mixed numbers.",
        yes: "Sets up complex-fraction ratios in the requested unit order and computes exact simplified unit rates accurately.",
      },
    },
  },

  "ccss.math.7.rp.a.2": {
    materials:
      "coordinate grids, ratio-testing tables, straightedges, and constant-of-proportionality cards",
    teach:
      "Two quantities x and y form a proportional relationship if and only if every non-zero pair shares the exact same ratio k = y / x, called the constant of proportionality. In the table (2, 7), (4, 14), and (6, 21), every ratio y / x equals 3.5, confirming proportionality with k = 3.5. Visually on a coordinate plane, every proportional relationship graphs as a straight line passing directly through the origin (0, 0). A straight line that misses the origin—such as y = 3x + 5—is linear but NOT proportional because its ratios y / x keep changing.",
    guided: {
      prompt:
        "Examine the table of pairs (2, 9), (4, 18), (6, 27), and (10, 45). Is y proportional to x, and if so, what is the constant of proportionality k?",
      choices: [
        "Yes, proportional with k = 9",
        "No, because x and y jump by unequal amounts",
        "Yes, proportional with k = 4.5",
      ],
      correct: 2,
      hint: "Divide y by x for every single row in the table and check whether all four quotients are equal.",
    },
    practice: {
      prompt:
        "Which collection of ordered pairs lies on the graph of a proportional relationship?",
      choices: [
        "(0, 4), (2, 10), and (4, 16)",
        "(0, 0), (3, 7.5), and (6, 15)",
        "(1, 2), (2, 4), and (3, 9)",
      ],
      correct: 1,
    },
    sort: {
      prompt:
        "Match each table, graph, or equation on the left to whether it is proportional (with its constant k) or non-proportional on the right.",
      pairs: [
        ["Table: (2, 1.5), (4, 3), (8, 6)", "Proportional, k = 0.75"],
        ["Straight line through (0, 3) and (2, 9)", "Not proportional"],
        ["Equation: y = 6.2x", "Proportional, k = 6.2"],
        ["Table: (1, 5), (2, 8), (3, 11)", "Not proportional"],
      ],
    },
    check: {
      prompt:
        "A climbing gym charges a $25 membership fee plus $15 per month, giving total costs of $40 for 1 month, $55 for 2 months, and $70 for 3 months. Why is total cost NOT proportional to months?",
      choices: [
        "The ratios 40/1, 55/2, and 70/3 are unequal, and the graph misses (0, 0)",
        "The monthly rate of $15 is smaller than the $25 membership fee",
        "The plotted points bend into a curved line rather than a straight ray",
      ],
      correct: 0,
    },
    reteach:
      "Run a two-part proportional test on any table or graph: first check the 'Zero Test'—when x is 0, must y also be 0? If a fixed signup fee or starting balance makes y non-zero at x = 0, the relationship fails proportionality immediately. Second, run the 'Constant Ratio Test' by adding a third column labeled y ÷ x beside the table: only when EVERY row yields the exact same number k is the relationship proportional.",
    transfer: {
      setting: "Comparing orchard stand prices",
      prompt:
        "At a local farm market, 3 pounds of Honeycrisp apples cost $5.40, 5 pounds cost $9.00, and 8 pounds cost $14.40. What is the constant of proportionality k in dollars per pound?",
      choices: ["$3.60 per pound", "$2.40 per pound", "$1.80 per pound"],
      correct: 2,
    },
    show: {
      prompt:
        "A proportional graph forms a straight ray starting at (0, 0) and passing through (5, 16). Determine the constant of proportionality k and the value of y when x = 15.",
      choices: [
        "k = 3.2 and y = 26",
        "k = 3.2 and y = 48",
        "k = 0.3125 and y = 48",
      ],
      correct: 1,
      rubric: {
        what: "testing for proportional relationships in tables and graphs and identifying the constant of proportionality k",
        notYet:
          "Assumes any straight-line table with constant additive steps is proportional without testing y/x or checking (0, 0).",
        partly:
          "Finds k accurately when x increases by 1, yet slips on non-unit tables or confuses x/y with y/x.",
        yes: "Tests tables and graphs reliably for proportionality, computes k = y/x accurately, and uses k to predict missing values.",
      },
    },
  },

  "ccss.math.7.rp.a.2c": {
    materials:
      "input-output function cards, unit-rate tables, equation-building strips, and dry-erase boards",
    teach:
      "Every proportional relationship is captured compactly by the equation y = kx, where k = y / x is the constant of proportionality. Suppose a 3-D printer builds 18 millimeters of height in 4 minutes at a steady rate. First compute k = 18 ÷ 4 = 4.5 millimeters per minute, then write h = 4.5t. Because the equation holds for every valid pair (t, h), substituting t = 12 minutes immediately predicts h = 4.5(12) = 54 millimeters.",
    guided: {
      prompt:
        "A bakery recipe calls for 6 cups of rolled oats for every 4 batches of granola bars. Which equation expresses total cups of oats c in terms of batches b?",
      choices: ["c = 1.5b", "c = 4b", "b = 1.5c"],
      correct: 0,
      hint: "Find cups per 1 batch by computing 6 ÷ 4, then multiply that constant by b to equal c.",
    },
    practice: {
      prompt:
        "An electric commuter scooter travels 21 miles in 1.5 hours at a constant proportional pace. Which equation relates distance d in miles to time t in hours?",
      choices: ["d = 19.5t", "d = 31.5t", "d = 14t"],
      correct: 2,
    },
    sort: {
      prompt:
        "Match each proportional relationship on the left to the equation that models it accurately on the right.",
      pairs: [
        ["7 concert tickets cost $52.50 (cost C for n tickets)", "C = 7.5n"],
        ["12 meters of cord weigh 30 grams (grams g for m meters)", "g = 2.5m"],
        ["8 hours of tutoring earn $144 (pay P for h hours)", "P = 18h"],
        ["5 gallons cover 1,750 sq ft (area A for g gallons)", "A = 350g"],
      ],
    },
    check: {
      prompt:
        "The price y of bulk trail mix is proportional to its weight x in pounds, and 2.5 pounds cost $11.25. Which equation models the relationship, and how much do 6 pounds cost?",
      choices: [
        "y = 4.5x, so 6 pounds cost $22.50",
        "y = 4.5x, so 6 pounds cost $27.00",
        "y = 8.75x, so 6 pounds cost $52.50",
      ],
      correct: 1,
    },
    reteach:
      "Prevent swapping the two variables by testing your written equation with the original pair of numbers from the story! If 6 cups of oats make 4 batches, test c = 1.5b with b = 4: c = 1.5(4) = 6 cups—match! Testing the swapped equation b = 1.5c with c = 6 would give b = 9 batches instead of 4, immediately flagging the flip before you move on.",
    transfer: {
      setting: "Programming a solar water pump",
      prompt:
        "A garden pump transfers 45 liters of water every 12 minutes at a constant rate. Which equation gives total liters w pumped in m minutes?",
      choices: ["w = 3.75m", "w = 3.25m", "w = 0.27m"],
      correct: 0,
    },
    show: {
      prompt:
        "On a topographic hiking map, 3/4 inch represents 15 actual miles. Write the proportional equation giving actual miles M from map inches i.",
      choices: ["M = 11.25i", "M = 15.75i", "M = 20i"],
      correct: 2,
      rubric: {
        what: "writing proportional equations of the form y = kx from verbal descriptions, tables, and fractional rates",
        notYet:
          "Reverses dependent and independent variables (writing x = ky instead of y = kx) or uses an additive term instead of a multiplier.",
        partly:
          "Writes y = kx accurately for whole-number constants, yet needs support computing fractional or decimal constants of proportionality.",
        yes: "Determines k accurately in integer, decimal, or fraction form, writes y = kx cleanly, and applies the equation to solve for unknowns.",
      },
    },
  },

  "ccss.math.7.rp.a.2d": {
    materials:
      "labeled first-quadrant proportional graphs, point-interpretation sentence frames, coordinate rulers, and dry-erase boards",
    teach:
      "Every point (x, y) on a proportional graph states a concrete relationship anchored to the axis titles: x units of the horizontal quantity pair with y units of the vertical quantity. Suppose a graph plots hours worked (x) against dollars earned (y) through (0, 0), (1, 14.5), and (4, 58). The origin (0, 0) means 0 hours worked earn $0; the special point (1, 14.5) directly reveals the unit rate of $14.50 per hour; and (4, 58) shows that 4 hours earn $58.",
    guided: {
      prompt:
        "A proportional graph plots gallons of paint (x) on the horizontal axis against square feet covered (y) on the vertical axis, passing through (1, 350) and (3, 1050). What does (1, 350) represent?",
      choices: [
        "350 gallons of paint cover 1 square foot",
        "1 gallon of paint covers 350 square feet",
        "Each additional square foot requires 350 gallons",
      ],
      correct: 1,
      hint: "Read the x-coordinate (1) with the horizontal axis unit (gallons) and the y-coordinate (350) with the vertical axis unit (square feet).",
    },
    practice: {
      prompt:
        "A proportional graph of cups of flour (x) versus muffins baked (y) passes through the point (4, 24). Which ordered pair on the same line shows the unit rate per 1 cup of flour?",
      choices: ["(1, 6)", "(6, 1)", "(1, 20)"],
      correct: 0,
    },
    sort: {
      prompt:
        "A proportional graph relates minutes climbing (x) to meters gained (y) via y = 12x. Match each plotted point on the left to its exact meaning on the right.",
      pairs: [
        ["(0, 0)", "0 meters gained in 0 minutes"],
        ["(1, 12)", "Unit rate of 12 meters per minute"],
        ["(5, 60)", "60 meters gained in 5 minutes"],
        ["(2.5, 30)", "30 meters gained in 2.5 minutes"],
      ],
    },
    check: {
      prompt:
        "On a proportional graph linking pounds of coffee beans (x) to total cost in dollars (y), the ray passes through (4, 34). What do (0, 0) and the unit-rate point (1, r) represent?",
      choices: [
        "(0, 0) means 0 pounds cost $8.50; unit-rate point is (8.5, 1)",
        "(0, 0) means 0 pounds cost $0; unit-rate point is (1, 30)",
        "(0, 0) means 0 pounds cost $0; unit-rate point is (1, 8.5)",
      ],
      correct: 2,
    },
    reteach:
      "Write the axis units directly above the two numbers in an ordered pair before interpreting it: for (x = minutes, y = liters), label (8, 20) as (8 minutes, 20 liters). To slide straight to the unit-rate point (1, r), divide BOTH coordinates by the x-value: (8 ÷ 8, 20 ÷ 8) = (1, 2.5), immediately reading '1 minute dispenses 2.5 liters.'",
    transfer: {
      setting: "Reading a greenhouse chart",
      prompt:
        "A proportional graph displays minutes of drip irrigation (x) against liters of water dispensed (y) and passes through (8, 20). Which statement accurately interprets (1, 2.5) on that line?",
      choices: [
        "2.5 minutes of watering dispense 1 liter of water",
        "The irrigation system dispenses 2.5 liters every 1 minute",
        "The greenhouse soil starts with 2.5 liters before watering begins",
      ],
      correct: 1,
    },
    show: {
      prompt:
        "A proportional graph of crates loaded (x) versus total mass in kilograms (y) passes through (6, 27). Which other point lies on the line, and what does it mean?",
      choices: [
        "(10, 45), meaning 10 crates have a mass of 45 kilograms",
        "(10, 31), meaning 10 crates have a mass of 31 kilograms",
        "(45, 10), meaning 10 crates have a mass of 45 kilograms",
      ],
      correct: 0,
      rubric: {
        what: "interpreting points (x, y), (0, 0), and (1, r) on graphs of proportional relationships in context",
        notYet:
          "Reverses the x- and y-axis meanings when reading ordered pairs or adds a fixed offset instead of scaling from (0, 0).",
        partly:
          "Reads concrete points like (4, 24) accurately, yet needs prompting to locate or interpret (1, r) when r is a decimal.",
        yes: "Interprets arbitrary points, the origin (0, 0), and the unit-rate point (1, r) accurately with proper contextual units.",
      },
    },
  },

  "ccss.math.7.rp.a.3": {
    materials:
      "percent double number lines, retail receipt cards, simple-interest formula cards, and four-function calculators",
    teach:
      "Multistep percent problems chain proportional relationships one step at a time, applying each percent strictly to the CURRENT amount rather than combining percents blindly. Suppose a $60 jacket is discounted 20% and then taxed 8%. First find the sale price: $60 × 0.80 = $48.00; then apply 8% tax to $48.00: $48.00 × 1.08 = $51.84. For percent change or percent error, always divide the absolute difference by the ORIGINAL (or ACTUAL) reference value: measuring 19.2 cm on a 20 cm rod yields |19.2 - 20| ÷ 20 = 0.8 ÷ 20 = 0.04 = 4% error.",
    guided: {
      prompt:
        "An $80 backpack is discounted 25%, and 6% sales tax is added to the discounted price. What is the final checkout total?",
      choices: ["$63.60", "$64.80", "$66.00"],
      correct: 0,
      hint: "Find 75% of $80 first to get the sale price ($60), then multiply $60 by 1.06 for the 6% tax.",
    },
    practice: {
      prompt:
        "A chemistry student estimates a mineral sample's mass as 46 grams, whereas a digital balance measures its actual mass as 50 grams. What is the percent error of the estimate?",
      choices: ["4%", "8%", "8.7%"],
      correct: 1,
    },
    sort: {
      prompt:
        "Match each real-world percent problem on the left to its exact numerical result on the right.",
      pairs: [
        ["Simple interest on $400 at 5% per year for 3 years", "$60"],
        ["Wholesale $50 skateboard marked up by 40%", "$70"],
        ["6% sales commission on $1,500 in orders", "$90"],
        ["Percent increase when attendance rises from 40 to 52", "30%"],
      ],
    },
    check: {
      prompt:
        "A dinner subtotal is $45.00 before tax. Sales tax is 8%, and the customer leaves a 20% tip computed on the pre-tax $45.00 subtotal. What is the total paid?",
      choices: ["$54.00", "$58.32", "$57.60"],
      correct: 2,
    },
    reteach:
      "Anchor every percent problem to the question 'Percent OF WHAT?' On a discount followed by tax, the discount is a percent of the original sticker price, whereas the sales tax is a percent of the NEW discounted price. On percent change or percent error, write the ratio (|New - Original| ÷ Original) or (|Measured - Actual| ÷ Actual) before dividing—the denominator is ALWAYS the starting or true actual quantity, never the estimate or ending quantity.",
    transfer: {
      setting: "Managing a sports shop",
      prompt:
        "A shop buys tennis rackets wholesale for $40 each, applies a 60% retail markup, and later puts them on a 25% off clearance sale. What is the clearance price?",
      choices: ["$48", "$54", "$44"],
      correct: 0,
    },
    show: {
      prompt:
        "Last semester a middle-school robotics league enrolled 32 students; this semester it enrolls 40 students. What is the percent increase in enrollment?",
      choices: ["20%", "25%", "8%"],
      correct: 1,
      rubric: {
        what: "solving multistep ratio and percent problems including tax, tips, markups, discounts, interest, commission, percent change, and percent error",
        notYet:
          "Adds or subtracts consecutive percents directly onto the starting price or divides percent change by the new value instead of the original.",
        partly:
          "Computes single-step percent amounts accurately, yet slips on chained markup-discount steps or choosing the reference denominator.",
        yes: "Chains proportional percent multipliers in exact sequence and computes percent change, error, interest, tax, and commission accurately.",
      },
    },
  },

  // =========================================================================
  // STATISTICS AND PROBABILITY (11 skills)
  // =========================================================================

  "ccss.math.7.sp.a.1": {
    materials:
      "population-vs-sample scenario cards, random-number table strips, survey-design critique checklists, and dry-erase boards",
    teach:
      "When measuring every individual in a large population is impractical, statisticians study a smaller subset called a sample. Sample statistics support valid generalizations about the entire population ONLY when the sample is representative—meaning random selection gives every member of the population a fair, known chance of being chosen. Drawing 60 student IDs at random from the complete school roster creates a representative sample, whereas surveying only students exiting basketball practice introduces bias because athletes are overrepresented.",
    guided: {
      prompt:
        "A middle-school principal wants to learn which new cafeteria side dish all 840 students prefer. Which sampling plan is most likely to represent the full student body?",
      choices: [
        "Surveying the first 50 students who arrive for early band practice",
        "Using a computer to randomly draw 60 student IDs from the entire roster",
        "Posting an optional paper ballot outside the robotics club room",
      ],
      correct: 1,
      hint: "Look for the method that gives every one of the 840 students an equal chance of selection without favoring one club or schedule.",
    },
    practice: {
      prompt:
        "A parks planner interviews 40 dog owners inside a fenced dog park to gauge whether town residents prefer funding a skate plaza or a second dog run. Why do these results fail to represent all town residents?",
      choices: [
        "Because 40 responses is an even number of interviews",
        "Because residents cannot evaluate two park options at once",
        "Because the survey overrepresents dog owners and omits other residents",
      ],
      correct: 2,
    },
    sort: {
      prompt:
        "Match each survey plan on the left to whether it produces a random representative sample or a biased sample on the right.",
      pairs: [
        ["Drawing 50 resident names blindly from the full town registry", "Random representative sample"],
        ["Polling only shoppers leaving a health-food market about diet habits", "Biased convenience sample"],
        ["Assigning every 7th grader a number and picking 40 with a random generator", "Random representative sample"],
        ["Tallying optional call-in votes during a late-night sports broadcast", "Biased voluntary-response sample"],
      ],
    },
    check: {
      prompt:
        "Which statement accurately explains why a random sample of 80 students from a 900-student school supports valid inferences about the school?",
      choices: [
        "Random selection prevents systematic favoritism so the sample reflects the full school's mix",
        "Random selection guarantees the sample results match the entire school with zero variation",
        "Random selection ensures every student in the 900-student school completes the survey",
      ],
      correct: 0,
    },
    reteach:
      "Ask two diagnostic questions whenever you audit a survey: 'Who is in the target population?' and 'Who was left out—or over-included—by how the respondents were chosen?' Convenience sampling (asking whoever walks by one location) and voluntary-response sampling (only hearing from people motivated to call or click) both skew results toward strong opinions or specific groups. Putting every population member on an equal footing through random selection is what earns the right to generalize.",
    transfer: {
      setting: "Checking quality at a bakery",
      prompt:
        "A bakery produces 2,000 granola bars daily and wants to verify average bar weight without opening every box. Which sampling plan gives the most reliable check?",
      choices: [
        "Weighing only the first 25 bars from the early morning batch",
        "Randomly selecting 40 bars drawn across all batches throughout the day",
        "Weighing only bars whose wrappers feel slightly heavier than average",
      ],
      correct: 1,
    },
    show: {
      prompt:
        "Seventh-grade student council officers poll every student seated at the front cafeteria table about extending library hours. Which redesign corrects the sampling bias?",
      choices: [
        "Interview twice as many students seated at the same front cafeteria table",
        "Survey only students who are currently checking out books in the library",
        "Select a random list of students drawn across every seventh-grade homeroom",
      ],
      correct: 2,
      rubric: {
        what: "explaining how random, representative sampling supports valid generalizations about a population and identifying sampling bias",
        notYet:
          "Assumes increasing the size of a biased convenience group eliminates bias or expects a random sample to match the population with zero error.",
        partly:
          "Distinguishes clearly biased surveys from random ones, yet needs support articulating why voluntary or location-based groups skew results.",
        yes: "Identifies populations accurately, spots convenience and voluntary-response bias, and explains why random selection supports valid inference.",
      },
    },
  },

  "ccss.math.7.sp.a.2": {
    materials:
      "colored bead population jars, random-sampling scoops, dot-plot boards for repeated sample estimates, and proportion strips",
    teach:
      "Once a random sample is collected, proportional reasoning scales the sample statistic up to estimate a population quantity. If 18 of 50 randomly selected students in a 600-student school ride bikes, estimate (18 ÷ 50) × 600 = 216 bike riders. Because different random samples from the exact same population naturally fluctuate a little, generating multiple same-size random samples (producing estimates like 204, 216, 228, and 212) lets you locate a reliable central estimate near 215 while gauging typical sampling variability.",
    guided: {
      prompt:
        "In a random inspection of 40 LED bulbs from a warehouse crate of 1,200 bulbs, 3 bulbs are defective. About how many defective bulbs should be expected in the entire crate?",
      choices: [
        "36 defective bulbs",
        "120 defective bulbs",
        "90 defective bulbs",
      ],
      correct: 2,
      hint: "Find the sample fraction 3/40, then multiply (3/40) by the full population of 1,200 bulbs.",
    },
    practice: {
      prompt:
        "Five separate random samples of 50 seventh graders find these percents preferring digital textbooks: 58%, 62%, 60%, 56%, and 64%. Combining all five samples, what is the strongest population estimate?",
      choices: [
        "About 60%, with sample variation spanning 56% to 64%",
        "Exactly 64%, relying on the largest measured sample",
        "About 50%, assuming students split evenly between formats",
      ],
      correct: 0,
    },
    sort: {
      prompt:
        "Match each random-sample result on the left to the proportional population estimate on the right.",
      pairs: [
        ["12 of 40 sampled fish are tagged in a 500-fish pond", "150 tagged fish"],
        ["21 of 60 sampled students walk in an 800-student school", "280 walkers"],
        ["15 of 50 sampled apples are Honeycrisp in a 300-apple crate", "90 Honeycrisp apples"],
        ["9 of 30 sampled voters back a trail in a 1,500-voter town", "450 supporters"],
      ],
    },
    check: {
      prompt:
        "Four random samples of 30 backpacks each from one middle school yield sample mean weights of 8.4 lb, 8.9 lb, 8.6 lb, and 9.1 lb. Why do these four estimates differ slightly?",
      choices: [
        "At least three of the four sample averages contain arithmetic mistakes",
        "Different random subsets naturally vary slightly around the true population mean",
        "The school's overall average backpack weight shifts sharply every minute",
      ],
      correct: 1,
    },
    reteach:
      "Set up a labeled proportion to scale any random sample up to the population: (Part in Sample) / (Sample Size) = (Estimated Part in Population) / (Population Size). Check the scaling factor between sample size and population size—if the full population is 30 times larger than the sample (1,200 ÷ 40 = 30), multiply the sample count by 30 as well. When several same-size samples are available, plotting their estimates on a quick dot plot reveals both the center and how tightly the estimates cluster.",
    transfer: {
      setting: "Surveying trees in a reserve",
      prompt:
        "Foresters draw three random samples of 50 trees each from a 2,000-tree preserve and count 14, 16, and 15 maples. Pooling the three samples (45 maples out of 150 trees), about how many maples grow in the preserve?",
      choices: ["450 maple trees", "900 maple trees", "600 maple trees"],
      correct: 2,
    },
    show: {
      prompt:
        "A random poll of 75 commuters out of 1,500 office-park employees finds that 27 commute by train. Estimate how many employees in the office park commute by train.",
      choices: ["540 workers", "405 workers", "600 workers"],
      correct: 0,
      rubric: {
        what: "drawing proportional population inferences from random samples and gauging variation across multiple same-size samples",
        notYet:
          "Adds sample counts directly to population totals or expects repeated random samples to yield identical statistics.",
        partly:
          "Scales a single clean random sample accurately, yet needs support pooling multiple samples or interpreting sampling variation.",
        yes: "Uses proportional reasoning accurately to infer population totals and interprets spread across repeated same-size random samples.",
      },
    },
  },

  "ccss.math.7.sp.b.3": {
    materials:
      "aligned dual dot-plot boards, box-plot overlays, MAD and IQR calculation strips, and variability ruler cards",
    teach:
      "Judging how far apart two data distributions truly sit requires measuring the gap between their centers IN UNITS OF THEIR SPREAD—either mean absolute deviation (MAD) or interquartile range (IQR). Suppose Track Team A averages a 4.8 m long jump (MAD 0.4 m) and Track Team B averages 6.0 m (MAD 0.4 m). The difference between means is 6.0 - 4.8 = 1.2 m, and dividing by the common MAD gives 1.2 ÷ 0.4 = 3 MADs apart. A gap of 2 or more MADs (or IQRs) signals very little overlap, whereas a gap under 1 MAD signals heavy overlap.",
    guided: {
      prompt:
        "Class A's quiz scores have mean 78 and MAD 4, while Class B's scores have mean 86 and MAD 4. Express the separation between their means as a multiple of the MAD.",
      choices: [
        "8 times the MAD",
        "0.5 times the MAD",
        "2 times the MAD",
      ],
      correct: 2,
      hint: "Subtract the two means (86 - 78) first, then divide that gap by the common MAD of 4.",
    },
    practice: {
      prompt:
        "Two heirloom tomato varieties reach median heights of 64 cm and 79 cm, and both share an interquartile range (IQR) of 5 cm. How many IQRs separate the medians, and what does this indicate about visual overlap?",
      choices: [
        "3 IQRs apart, indicating heavy overlap between the two plots",
        "3 IQRs apart, indicating very little overlap between the two plots",
        "15 IQRs apart, indicating moderate overlap between the two plots",
      ],
      correct: 1,
    },
    sort: {
      prompt:
        "Match each pair of similar-spread data sets on the left to the distance between their centers measured in MAD units on the right.",
      pairs: [
        ["Means 50 and 56, common MAD = 3", "2 MADs apart"],
        ["Means 42 and 44, common MAD = 4", "0.5 MAD apart"],
        ["Means 70 and 82, common MAD = 4", "3 MADs apart"],
        ["Means 18 and 24, common MAD = 6", "1 MAD apart"],
      ],
    },
    check: {
      prompt:
        "Dataset X has mean 32 with MAD 6, and Dataset Y has mean 35 with MAD 6, putting their centers (35 - 32) ÷ 6 = 0.5 MAD apart. What does this ratio reveal about the two dot plots?",
      choices: [
        "The two distributions overlap heavily because their centers sit only half a MAD apart",
        "The two distributions show zero overlap anywhere along the number line",
        "Every single observation in Dataset Y lies strictly above every value in Dataset X",
      ],
      correct: 0,
    },
    reteach:
      "Think of MAD or IQR as the custom ruler for comparing two dot plots: a 6-point gap between means looks huge when the MAD is only 2 points (6 ÷ 2 = 3 MADs, tiny overlap), yet that exact same 6-point gap looks tiny when the MAD is 12 points (6 ÷ 12 = 0.5 MAD, massive overlap). Always follow two steps: subtract the two centers first, then divide by the shared measure of variability.",
    transfer: {
      setting: "Testing battery runtimes",
      prompt:
        "Brand P rechargeable cells last an average of 14.5 hours (MAD 1.5 hours), while Brand Q cells average 19.0 hours (MAD 1.5 hours). How many MADs separate the two brand averages?",
      choices: ["4.5 MADs", "1.5 MADs", "3 MADs"],
      correct: 2,
    },
    show: {
      prompt:
        "Two seventh-grade swim squads post mean 50-meter times of 36.2 seconds and 39.7 seconds, each with a MAD of 1.4 seconds. Express the gap between their means as a multiple of the MAD.",
      choices: ["3.5 MADs", "2.5 MADs", "1.4 MADs"],
      correct: 1,
      rubric: {
        what: "assessing visual overlap of two distributions and expressing center separation as a multiple of variability (MAD or IQR)",
        notYet:
          "Compares raw differences between centers without dividing by variability or reverses the interpretation of large vs. small MAD multiples.",
        partly:
          "Computes (difference of centers) ÷ variability accurately for whole-number multiples, yet needs support connecting that ratio to overlap.",
        yes: "Computes center separation in MAD or IQR units accurately and interprets visual overlap cleanly.",
      },
    },
  },

  "ccss.math.7.sp.b.4": {
    materials:
      "side-by-side box plots, paired sample summary tables, center-and-spread comparison frames, and dry-erase boards",
    teach:
      "Drawing informal comparative inferences about two populations requires examining BOTH a measure of center (mean or median) AND a measure of variability (MAD or IQR) from random samples. Use mean with MAD for symmetric data without outliers, and median with IQR whenever data are skewed or contain extreme outliers. If random samples show 7th graders read a median of 25 minutes/night (IQR 8) while 8th graders read a median of 38 minutes/night (IQR 8), the 13-minute gap (over 1.6 IQRs) supports inferring that 8th graders generally read longer each night.",
    guided: {
      prompt:
        "Random samples of daily step counts give Group A median 7,200 (IQR 1,200) and Group B median 9,600 (IQR 1,200). Which comparative inference is best supported?",
      choices: [
        "Group B generally logs noticeably more daily steps, with a median 2 IQRs higher",
        "Every person in Group B walks more steps than every person in Group A",
        "Both groups have identical walking habits because their IQRs are equal",
      ],
      correct: 0,
      hint: "Compare the 2,400-step difference between medians against the 1,200-step IQR, and avoid claiming 'every individual' from a sample summary.",
    },
    practice: {
      prompt:
        "Random samples of backpack weights show West Middle has mean 9.4 lb (MAD 0.8 lb) and East Middle has mean 9.5 lb (MAD 2.4 lb). Which comparison captures BOTH center and spread accurately?",
      choices: [
        "East Middle backpacks are far heavier on average and much more uniform",
        "West Middle backpacks are substantially heavier on average than East Middle",
        "Both schools share nearly the same average weight, yet East Middle weights vary three times as much",
      ],
      correct: 2,
    },
    sort: {
      prompt:
        "Match each paired random-sample summary on the left to the strongest statistical conclusion on the right.",
      pairs: [
        ["Same median; Group 1 IQR = 4, Group 2 IQR = 12", "Matching centers, Group 2 is far more spread out"],
        ["Group 1 mean = 82 (MAD 3), Group 2 mean = 70 (MAD 3)", "Group 1 tends to score meaningfully higher"],
        ["Group 1 mean = 50 (MAD 8), Group 2 mean = 52 (MAD 8)", "Weak evidence of a genuine population difference"],
        ["Both groups skewed with one extreme outlier", "Compare centers and spreads using median and IQR"],
      ],
    },
    check: {
      prompt:
        "Random samples of monthly rainfall (in inches) for City R and City S each contain one extreme hurricane month. Which pair of statistics provides the fairest comparison of typical rainfall and spread?",
      choices: [
        "Mean and full range, which amplify the extreme hurricane month",
        "Median and interquartile range (IQR), which resist pull from outliers",
        "Minimum and maximum alone, which skip the middle half of the data",
      ],
      correct: 1,
    },
    reteach:
      "Always build comparative statements with cautious statistical language—phrases like 'tends to be higher' or 'generally shows more variability'—because samples overlap and never guarantee that every individual in one group beats every individual in the other. Check center first ('Which group typically sits higher?'), check spread second ('Which group is more consistent vs. widely scattered?'), and check shape third ('Do outliers require median + IQR instead of mean + MAD?').",
    transfer: {
      setting: "Comparing bike-share stations",
      prompt:
        "Random samples of ride durations show Downtown Station has median 14 min (IQR 6 min) and Riverfront Station has median 23 min (IQR 6 min). What can a transit planner reasonably infer?",
      choices: [
        "Riverfront rides tend to last longer, sitting 9 minutes (1.5 IQRs) higher in median",
        "Downtown rides are generally longer and more consistent than Riverfront rides",
        "No rider departing Downtown ever takes a trip longer than 14 minutes",
      ],
      correct: 0,
    },
    show: {
      prompt:
        "Random samples of science quiz scores yield Section 1 mean 84 (MAD 2.5) and Section 2 mean 81 (MAD 7.5). Which comparative inference addresses both center and variability accurately?",
      choices: [
        "Section 1 outperforms Section 2 by at least 3 points on every single student quiz",
        "Section 2 displays tighter score consistency around its mean than Section 1",
        "Section 1 posts a modestly higher average along with much tighter score consistency than Section 2",
      ],
      correct: 2,
      rubric: {
        what: "drawing informal comparative inferences about two populations using measures of center and variability from random samples",
        notYet:
          "Overgeneralizes sample averages to every individual in a population or ignores spread when comparing two samples.",
        partly:
          "Compares centers accurately, yet needs prompting to incorporate MAD/IQR consistency or select outlier-resistant statistics.",
        yes: "Integrates center, variability, and distribution shape cleanly to draw accurate, appropriately qualified comparative inferences.",
      },
    },
  },

  "ccss.math.7.sp.c.5": {
    materials:
      "0-to-1 probability number-line strips, likelihood benchmark cards, color-tile bags, and dry-erase boards",
    teach:
      "The probability of any chance event is a number between 0 and 1 (equivalently 0% to 100%) that quantifies how likely the event is to happen. A probability of 0 means impossible, 1 means certain, and 1/2 (0.5 or 50%) means as likely to happen as not. Values close to 0 (like 0.08) indicate unlikely events, while values close to 1 (like 0.92) indicate likely events—and no valid probability can ever be negative or exceed 1.",
    guided: {
      prompt:
        "A regional weather forecast lists a 0.85 probability of rain tomorrow afternoon. How should that chance be classified on the 0-to-1 scale?",
      choices: ["Impossible", "Likely", "Neither likely nor unlikely"],
      correct: 1,
      hint: "Locate 0.85 on a 0-to-1 number line: it sits well above 0.5 and close to 1.",
    },
    practice: {
      prompt:
        "Which value CANNOT represent the probability of any chance event?",
      choices: ["1.15", "0.04", "7/8"],
      correct: 0,
    },
    sort: {
      prompt:
        "Match each probability number on the left to its corresponding likelihood label on the 0-to-1 scale on the right.",
      pairs: [
        ["0.0", "Impossible"],
        ["1/12", "Unlikely"],
        ["0.5", "As likely as not"],
        ["11/12", "Likely"],
      ],
    },
    check: {
      prompt:
        "An opaque pouch holds 10 blue marbles, 9 green marbles, and 1 yellow marble. Drawing one marble at random, which probability and description match pulling yellow?",
      choices: [
        "0.50, making yellow as likely as not",
        "0.95, making yellow very likely",
        "0.05, making yellow unlikely",
      ],
      correct: 2,
    },
    reteach:
      "Picture a horizontal number line running strictly from 0 on the left to 1 on the right, with 1/2 (0.5) right in the exact middle. Convert any fraction or percent to a decimal before placing it on the line: 1/20 = 0.05 sits right next to 0 (unlikely), 1/2 = 0.50 sits dead center (neither likely nor unlikely), and 9/10 = 0.90 sits near 1 (likely). Anything off the ends of the segment (below 0 or above 1) is mathematically impossible as a probability.",
    transfer: {
      setting: "Running a school raffle",
      prompt:
        "Out of 100 raffle tickets sold, Maya bought 4 tickets and Leo bought 50 tickets. How do their winning probabilities compare on the 0-to-1 scale?",
      choices: [
        "Maya's probability is 0.40 (likely) and Leo's is 0.50 (certain)",
        "Maya's probability is 0.04 (unlikely) and Leo's is 0.50 (as likely as not)",
        "Both Maya and Leo hold probabilities greater than 1",
      ],
      correct: 1,
    },
    show: {
      prompt:
        "A standard six-sided die numbered 1 through 6 is rolled once. What is the probability of rolling a number less than 7, and what does that number signify?",
      choices: [
        "1, meaning the event is certain to happen",
        "5/6, meaning the event is likely but not certain",
        "0, meaning the event is impossible",
      ],
      correct: 0,
      rubric: {
        what: "expressing probabilities of chance events as numbers from 0 to 1 and interpreting their likelihood benchmarks",
        notYet:
          "Accepts numbers above 1 or below 0 as probabilities or confuses 0.05 with 50%.",
        partly:
          "Places 0, 1/2, and 1 accurately, yet needs support converting small or large fractions into decimals to judge likelihood.",
        yes: "Assigns valid probabilities strictly within [0, 1] and interprets impossible, unlikely, half-chance, likely, and certain events accurately.",
      },
    },
  },

  "ccss.math.7.sp.c.6": {
    materials:
      "coins, thumbtacks, multi-trial tally sheets, relative-frequency graphs, and four-function calculators",
    teach:
      "Experimental probability estimates an event's chance from its long-run relative frequency: (number of times the event occurred) ÷ (total number of trials). If a thumbtack lands point-up 114 times in 300 tosses, its estimated probability is 114 ÷ 300 = 0.38. In reverse, knowing a probability p lets you predict approximate counts across N future trials by multiplying p × N: a 0.38 chance across 500 tosses predicts about 0.38 × 500 = 190 point-up landings. Larger numbers of trials produce steadier relative frequencies closer to the true probability.",
    guided: {
      prompt:
        "A classroom spinner lands on teal 42 times in 120 spins. What is the experimental probability of teal, and about how many teal landings are predicted in 200 spins?",
      choices: [
        "0.35, predicting about 70 times",
        "0.42, predicting about 84 times",
        "0.35, predicting about 35 times",
      ],
      correct: 0,
      hint: "Compute 42 ÷ 120 first to get the relative frequency, then multiply that decimal by 200.",
    },
    practice: {
      prompt:
        "A fair six-sided number cube is rolled 450 times. Approximately how many rolls are predicted to show a multiple of 3 (either 3 or 6)?",
      choices: ["75 times", "150 times", "225 times"],
      correct: 1,
    },
    sort: {
      prompt:
        "Match each probability or experimental record on the left to its predicted count on the right.",
      pairs: [
        ["Probability 0.25 across 320 trials", "80 times"],
        ["Probability 3/8 across 240 trials", "90 times"],
        ["18 hits in 60 tries; predict for 200 tries", "60 times"],
        ["Probability 0.65 across 200 trials", "130 times"],
      ],
    },
    check: {
      prompt:
        "Maya flips a fair coin 10 times and records 7 heads (0.70), while Devon flips the same coin 1,000 times and records 512 heads (0.512). Why is Devon's relative frequency closer to 0.50?",
      choices: [
        "Coins gradually become more balanced after 500 tosses",
        "1,000 is an exact multiple of 10 flips",
        "Long-run relative frequencies stabilize closer to the true probability as trials grow",
      ],
      correct: 2,
    },
    reteach:
      "Keep the two directions of experimental probability crystal clear: moving FROM data TO probability means dividing (successes ÷ trials), whereas moving FROM probability TO predicted count means multiplying (probability × planned trials). Remember that a prediction like 'about 150 times in 450 rolls' is an approximate center—actual counts will bounce a little above or below 150 due to chance, yet the FRACTION of successes tightens around 1/3 as the trial count climbs.",
    transfer: {
      setting: "Tracking basketball free throws",
      prompt:
        "Over several weeks of practice, Jordan makes 108 out of 150 free throws. Based on this long-run frequency, about how many free throws is Jordan expected to make in the next 25 attempts?",
      choices: ["18 free throws", "15 free throws", "21 free throws"],
      correct: 0,
    },
    show: {
      prompt:
        "An optical inspection sensor flags 28 scratched lenses out of 800 checked. Using this relative frequency, about how many scratched lenses should the plant expect in a production run of 2,000 lenses?",
      choices: ["56 lenses", "70 lenses", "140 lenses"],
      correct: 1,
      rubric: {
        what: "approximating probabilities from long-run relative frequencies and predicting approximate frequencies from probabilities",
        notYet:
          "Uses raw observed counts instead of dividing by total trials or adds trial counts rather than multiplying by probability.",
        partly:
          "Computes relative frequency cleanly, yet needs support scaling to a new trial count or explaining why larger trial counts stabilize estimates.",
        yes: "Calculates experimental probabilities accurately, predicts approximate counts across new trial sizes, and explains long-run convergence.",
      },
    },
  },

  "ccss.math.7.sp.c.7a": {
    materials:
      "uniform spinners, numbered tile bags, 12-sided polyhedral dice, and theoretical-versus-observed tally sheets",
    teach:
      "A uniform probability model assigns the exact same probability 1/n to each of n equally likely outcomes—for instance, 1/8 to every equal wedge of an 8-section spinner numbered 1 through 8. Under a uniform model, an event's theoretical probability equals (number of favorable outcomes) ÷ (total outcomes): spinning a number greater than 5 matches {6, 7, 8}, giving 3/8 = 0.375. When real data differ slightly from a uniform prediction (say 27 instead of 30 in 80 spins), ordinary random variation explains the gap; a massive discrepancy (like 58 out of 80) suggests the physical device is not truly uniform.",
    guided: {
      prompt:
        "A cloth bag holds 12 identical numbered tiles from 1 to 12. Under a uniform probability model, what is the probability of drawing a multiple of 4?",
      choices: ["1/3", "1/4", "1/6"],
      correct: 1,
      hint: "List all multiples of 4 from 1 to 12 ({4, 8, 12}), count them, and divide by 12 before simplifying.",
    },
    practice: {
      prompt:
        "Eight identical letter tiles spelling T-R-I-A-N-G-L-E are mixed face down and one tile is drawn at random. Under a uniform model, what is the probability of drawing a vowel (A, E, or I)?",
      choices: ["1/4", "5/8", "3/8"],
      correct: 2,
    },
    sort: {
      prompt:
        "A fair spinner has 10 equal wedges numbered 1 through 10. Match each event on the left to its exact theoretical probability on the right.",
      pairs: [
        ["Spinning an odd number", "1/2"],
        ["Spinning a multiple of 3", "3/10"],
        ["Spinning a number less than 5", "2/5"],
        ["Spinning a number greater than 8", "1/5"],
      ],
    },
    check: {
      prompt:
        "A uniform model predicts a fair six-sided die will land on 5 about 20 times in 120 rolls. In an experiment, the die lands on 5 a total of 52 times in 120 rolls. What is the most reasonable conclusion?",
      choices: [
        "The die may be weighted or unfair, since 52 sits far above the expected 20",
        "The uniform model fits closely, because any outcome below 120 is expected",
        "The next 120 rolls must produce zero 5s to even out the running total",
      ],
      correct: 0,
    },
    reteach:
      "Write out the complete list of equally likely outcomes before counting favorable matches—listing {1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12} and circling factors of 12 ({1, 2, 3, 4, 6, 12}) prevents missing 1 or 12 itself! Remember the complement shortcut too: P(not E) = 1 - P(E), so if 5 of 20 tokens are red (1/4), then non-red tokens make up 1 - 1/4 = 3/4.",
    transfer: {
      setting: "Running a tabletop game club",
      prompt:
        "A fair 12-sided die numbered 1 through 12 is rolled once. Under a uniform probability model, what is the probability of rolling a factor of 12?",
      choices: ["5/12", "1/2", "1/3"],
      correct: 1,
    },
    show: {
      prompt:
        "A prize jar contains 5 red, 5 blue, 5 green, and 5 gold identical tokens (20 total). Under a uniform model, what is the probability of drawing a token that is NOT red, and how many non-red draws are predicted across 80 draws with replacement?",
      choices: [
        "1/4, predicting 20 draws",
        "3/4, predicting 45 draws",
        "3/4, predicting 60 draws",
      ],
      correct: 2,
      rubric: {
        what: "developing uniform probability models, computing theoretical probabilities, and evaluating discrepancies against observed data",
        notYet:
          "Counts favorable outcomes without dividing by total equally likely outcomes or dismisses extreme discrepancies from uniform predictions.",
        partly:
          "Finds simple uniform fractions cleanly, yet omits edge values like 1 or n in factor lists or misapplies complement probabilities.",
        yes: "Builds uniform models accurately, computes and simplifies event and complement probabilities, and diagnoses meaningful model-data gaps.",
      },
    },
  },

  "ccss.math.7.sp.c.7b": {
    materials:
      "paper cups and bottle caps for asymmetric toss trials, frequency-table mats, unequal spinners, and calculators",
    teach:
      "Many real chance processes—like tossing a paper cup, dropping a bottle cap, or tracking menu selections—do NOT produce equally likely outcomes, so we build a non-uniform probability model directly from observed data. If 200 paper-cup tosses land 124 times on its side, 52 times rim-down, and 24 times rim-up, the empirical model assigns P(side) = 124/200 = 0.62, P(rim-down) = 52/200 = 0.26, and P(rim-up) = 24/200 = 0.12. In every valid probability model, all mutually exclusive outcome probabilities must add up to exactly 1 (0.62 + 0.26 + 0.12 = 1.00).",
    guided: {
      prompt:
        "In 250 spins of an unequal spinner, the pointer lands on red 105 times, blue 95 times, and yellow 50 times. Which probability model represents these observed frequencies?",
      choices: [
        "P(red) = 0.33, P(blue) = 0.33, P(yellow) = 0.34",
        "P(red) = 0.45, P(blue) = 0.35, P(yellow) = 0.20",
        "P(red) = 0.42, P(blue) = 0.38, P(yellow) = 0.20",
      ],
      correct: 2,
      hint: "Divide each color's count by the total 250 spins and check that the three decimals add to 1.00.",
    },
    practice: {
      prompt:
        "An empirical model for a weighted 4-sided die assigns P(1) = 0.15, P(2) = 0.30, and P(3) = 0.22. What must P(4) equal so the model is valid?",
      choices: ["0.33", "0.25", "0.43"],
      correct: 0,
    },
    sort: {
      prompt:
        "Over 400 orders at a taco stand, customers ordered 180 veggie, 120 chicken, 60 fish, and 40 bean tacos. Match each outcome on the left to its model probability on the right.",
      pairs: [
        ["P(veggie)", "0.45"],
        ["P(chicken)", "0.30"],
        ["P(fish)", "0.15"],
        ["P(bean)", "0.10"],
      ],
    },
    check: {
      prompt:
        "Using an observed paper-cup model with P(side) = 0.64, Maya predicts 64 side landings in 100 new tosses, yet observes 61. What best explains this small difference?",
      choices: [
        "Her model's probabilities must fail to sum to 1.00",
        "Natural random variability causes trial counts to fluctuate modestly around model predictions",
        "Paper cups should always be modeled with a uniform 1/3 probability for every orientation",
      ],
      correct: 1,
    },
    reteach:
      "Always check two non-negotiable rules when building an empirical probability model: first, compute each outcome's relative frequency by dividing its observed count by the grand total of all trials (never force 1/3 or 1/4 when outcomes are physically uneven); second, sum all outcome probabilities in your table to confirm they total exactly 1.00. To find the probability of 'Outcome A OR Outcome B' for disjoint outcomes, simply add their model probabilities together.",
    transfer: {
      setting: "Forecasting cafeteria demand",
      prompt:
        "Across 500 lunches, students picked pasta 215 times, salad 135 times, and soup 150 times. Under this observed model, what is P(pasta or soup) for the next student?",
      choices: ["0.43", "0.57", "0.73"],
      correct: 2,
    },
    show: {
      prompt:
        "A curved bottle cap is tossed 160 times, landing top-up 56 times, top-down 88 times, and on its rim 16 times. Using this observed probability model, how many top-down landings are predicted across 400 future tosses?",
      choices: [
        "220 top-down landings",
        "140 top-down landings",
        "240 top-down landings",
      ],
      correct: 0,
      rubric: {
        what: "constructing non-uniform probability models from observed frequencies and applying them to make predictions",
        notYet:
          "Forces equal probabilities onto visibly uneven processes or builds a probability table whose values do not sum to 1.",
        partly:
          "Computes individual empirical probabilities accurately, yet slips on missing-outcome sums or scaling predictions to larger trial counts.",
        yes: "Builds valid non-uniform models summing to 1 from observed data, combines disjoint probabilities, and interprets minor trial gaps accurately.",
      },
    },
  },

  "ccss.math.7.sp.c.8a": {
    materials:
      "paired coins and polyhedral dice, two-way outcome grids, colored marble bags, and fraction-simplification cards",
    teach:
      "A compound event joins two or more simple chance actions—such as flipping a coin AND rolling a six-sided die. Just like simple events, the probability of a compound event is the fraction of all equally likely outcomes in the compound sample space that match the event. Flipping a fair coin (2 outcomes) and rolling a fair die (6 outcomes) creates 2 × 6 = 12 equally likely outcomes. Getting Heads AND an even number matches 3 outcomes (H2, H4, H6), so its probability is 3/12 = 1/4.",
    guided: {
      prompt:
        "You flip a fair coin (H or T) and spin an equal 4-section spinner numbered 1 through 4. What is the probability of getting Tails AND a number greater than 2?",
      choices: ["1/2", "3/8", "1/4"],
      correct: 2,
      hint: "Count all 2 × 4 = 8 equally likely pairs first, then count how many pairs have T alongside either 3 or 4.",
    },
    practice: {
      prompt:
        "Two fair six-sided number cubes are rolled together, producing 36 equally likely ordered pairs. What is the probability that the sum of the two faces equals 7?",
      choices: ["1/12", "1/6", "7/36"],
      correct: 1,
    },
    sort: {
      prompt:
        "A fair coin is flipped 3 times (8 equally likely outcomes from HHH to TTT). Match each compound event on the left to its exact probability on the right.",
      pairs: [
        ["All three flips land Heads", "1/8"],
        ["Exactly two flips land Heads", "3/8"],
        ["At least one flip lands Tails", "7/8"],
        ["First flip and third flip match", "1/2"],
      ],
    },
    check: {
      prompt:
        "Pouch A holds 1 red, 1 blue, and 1 green marble, and Pouch B holds 1 striped and 1 polka-dot marble. Drawing one marble at random from each pouch, what is the probability of drawing blue AND striped?",
      choices: ["1/6", "1/5", "2/5"],
      correct: 0,
    },
    reteach:
      "Never add the outcome counts of separate stages—MULTIPLY them! A 3-marble pouch paired with a 2-marble pouch creates 3 × 2 = 6 ordered combinations, not 3 + 2 = 5. Once you have the exact denominator (total equally likely outcomes), systematically list or check off every pair that satisfies ALL parts of the event to get the numerator, then simplify the fraction.",
    transfer: {
      setting: "Selecting a lunch combo",
      prompt:
        "A cafeteria offers 3 main dishes (wrap, pasta, chili) and 4 drinks (water, milk, apple juice, lemonade), all equally likely in a surprise meal box. What is the probability a box holds pasta paired with either water or milk?",
      choices: ["1/4", "3/7", "1/6"],
      correct: 2,
    },
    show: {
      prompt:
        "Two fair 5-section spinners each numbered 1 through 5 are spun together, forming 25 equally likely ordered pairs. What is the probability that BOTH spinners land on an odd number?",
      choices: ["6/25", "9/25", "3/5"],
      correct: 1,
      rubric: {
        what: "computing probabilities of compound events as the fraction of matching outcomes out of the total sample space",
        notYet:
          "Adds stage counts instead of multiplying to find total outcomes or overlooks ordered pairs such as (3, 4) vs. (4, 3).",
        partly:
          "Finds single-outcome compound probabilities accurately, yet drops matching pairs on multi-outcome events like sums or both-odd pairs.",
        yes: "Determines total sample-space size accurately, counts every matching compound outcome without duplication, and simplifies probabilities cleanly.",
      },
    },
  },

  "ccss.math.7.sp.c.8b": {
    materials:
      "tree-diagram templates, two-way grid sheets, organized-list checklists, and color highlighters",
    teach:
      "Organized lists, two-way tables, and tree diagrams map every outcome in a compound sample space systematically so nothing gets skipped or counted twice. A two-way table is ideal for two-stage events—pairing 3 shirt colors (Navy, Gray, White) with 2 pant styles (Jeans, Shorts) fills 3 × 2 = 6 neat cells. For three or more stages—like picking bread (2 choices), filling (3 choices), and fruit (2 choices)—a tree diagram branches 2 → 3 → 2 from left to right, displaying all 2 × 3 × 2 = 12 complete paths so matching events can be circled directly.",
    guided: {
      prompt:
        "A tree diagram maps custom bicycle orders across 2 frame sizes, 3 paint colors, and 2 handlebar styles. How many complete bike outcomes appear at the right end of the tree?",
      choices: ["12 outcomes", "7 outcomes", "8 outcomes"],
      correct: 0,
      hint: "Each of the 2 frames branches into 3 colors, and each color branches into 2 handlebars—multiply 2 × 3 × 2.",
    },
    practice: {
      prompt:
        "An organized list for rolling a 4-sided die (1–4) and flipping a coin (H, T) gives 1H, 1T, 2H, 2T, 3H, 3T, 4H, 4T. Which subset matches the event 'even number OR Tails'?",
      choices: [
        "2T and 4T (2 outcomes)",
        "2H, 2T, 4H, 4T (4 outcomes)",
        "1T, 2H, 2T, 3T, 4H, 4T (6 outcomes)",
      ],
      correct: 2,
    },
    sort: {
      prompt:
        "Match each multi-stage chance setup on the left to the exact total number of outcomes in its sample space on the right.",
      pairs: [
        ["Flip 2 fair coins and roll a 6-sided die", "24 outcomes"],
        ["Pick 1 of 4 appetizers and 1 of 5 entrees", "20 outcomes"],
        ["Roll two 6-sided number cubes", "36 outcomes"],
        ["Spin a 3-color spinner twice in a row", "9 outcomes"],
      ],
    },
    check: {
      prompt:
        "In a 6-by-6 two-way table for rolling two fair six-sided dice, rows represent Die 1 (1–6) and columns represent Die 2 (1–6). How many table cells satisfy 'the two numbers differ by exactly 1'?",
      choices: ["5 cells", "10 cells", "12 cells"],
      correct: 1,
    },
    reteach:
      "Pay close attention to the connector word in an event description when highlighting cells or tree branches: 'AND' means an outcome must satisfy BOTH conditions simultaneously (smaller set), whereas 'OR' means satisfying the first condition, the second condition, or both—being careful never to count overlapping outcomes twice! For two dice, remember that (2, 3) and (3, 2) occupy two separate cells in the 6 × 6 grid.",
    transfer: {
      setting: "Selecting school electives",
      prompt:
        "A 3-by-3 table maps choosing 1 arts elective (Band, Choir, Theater) and 1 tech elective (Coding, Robotics, Design). How many of the 9 outcomes include Band, Coding, or both?",
      choices: ["5 outcomes", "6 outcomes", "4 outcomes"],
      correct: 0,
    },
    show: {
      prompt:
        "A tree diagram branches across 3 morning skies (Sunny, Cloudy, Rainy), 2 afternoon winds (Calm, Breezy), and 2 evening temperatures (Mild, Cool). How many total paths exist, and how many begin with Sunny and end with Mild?",
      choices: [
        "7 total paths, with 1 matching path",
        "12 total paths, with 4 matching paths",
        "12 total paths, with 2 matching paths",
      ],
      correct: 2,
      rubric: {
        what: "representing compound sample spaces using lists, tables, and tree diagrams and identifying subsets for everyday events",
        notYet:
          "Omits reverse ordered pairs in tables, adds branch counts instead of multiplying, or double-counts overlap on OR events.",
        partly:
          "Builds accurate 2-stage tables and 3-stage trees, yet slips when highlighting compound OR/AND subsets cleanly.",
        yes: "Constructs complete organized lists, tables, and tree diagrams and accurately identifies every outcome matching complex event criteria.",
      },
    },
  },

  "ccss.math.7.sp.c.8c": {
    materials:
      "random-digit tables (0–9), equal-sector spinners, fair dice and coins, and simulation trial-recording sheets",
    teach:
      "A simulation models a complex compound chance process using a convenient random device—such as coins, dice, spinners, or random digits 0–9—whose probabilities match the real situation exactly. Suppose a basketball player makes 70% of free throws and takes 2 shots. Assign digits 0–6 (7 of 10 digits = 70%) to a 'make' and 7–9 (30%) to a 'miss.' One trial reads a 2-digit pair (like 28 = make, miss). Running many trials and counting how many pairs have both digits in 0–6 estimates the compound probability of making both shots.",
    guided: {
      prompt:
        "Each cereal box holds 1 of 4 equally likely collector cards. Which simulation setup accurately models one trial of opening 5 boxes?",
      choices: [
        "Flip one fair coin 5 times to stand for the 4 cards",
        "Spin an equal 4-section spinner 5 times and log which cards appear",
        "Roll a 6-sided die 4 times and record every face that lands",
      ],
      correct: 1,
      hint: "Match BOTH parts of the real process: 4 equally likely outcomes per box (a 4-section spinner) repeated 5 times for 5 boxes.",
    },
    practice: {
      prompt:
        "An archer hits the bullseye 60% of the time. Using random digits 0–9 where 0–5 represent a hit and 6–9 a miss, review these 10 simulated 2-shot trials: 14, 72, 05, 89, 36, 41, 60, 23, 58, 98. What is the simulated probability of hitting BOTH shots?",
      choices: [
        "40% (4 out of 10 trials)",
        "60% (6 out of 10 trials)",
        "20% (2 out of 10 trials)",
      ],
      correct: 0,
    },
    sort: {
      prompt:
        "Match each real-world compound situation on the left to a valid random-device simulation design on the right.",
      pairs: [
        ["50% chance of rain on each of 3 days", "Flip a fair coin 3 times"],
        ["1/6 chance of a bonus turn across 4 spins", "Roll a 6-sided die 4 times"],
        ["30% chance of a red light at each of 2 crossings", "Draw 2 digits 0–9 with 0–2 as red"],
        ["25% chance of a wild card on each of 3 draws", "Spin an equal 4-part spinner 3 times"],
      ],
    },
    check: {
      prompt:
        "A city bus arrives late 20% of mornings. To simulate 5 school mornings with random digits 0–9, which digit assignment accurately represents the 20% late rate?",
      choices: [
        "Assign 1–2 as late and 3–9 as on time while skipping 0",
        "Assign 0–2 as late and 3–9 as on time",
        "Assign 0–1 as late and 2–9 as on time",
      ],
      correct: 2,
    },
    reteach:
      "Every solid simulation has three crisp parts: (1) Probability match—count carefully from 0! Digits 0–9 include TEN equally likely digits, so 0–1 is 2/10 = 20%, 0–2 is 3/10 = 30%, and 0–5 is 6/10 = 60%. (2) Trial definition—state clearly how many spins, rolls, or digits equal ONE complete trial (e.g., 3 digits for 3 at-bats). (3) Tally and divide—count how many complete trials meet the target condition, then divide by the total number of trials run.",
    transfer: {
      setting: "Running a science-fair booth",
      prompt:
        "A booth awards a prize if at least 2 of 3 independent 50%-chance coin stations succeed. Across 20 simulated 3-coin trials, 11 trials produce at least two Heads. What is the estimated winning probability?",
      choices: [
        "45% (9 out of 20)",
        "55% (11 out of 20)",
        "67% (2 out of 3)",
      ],
      correct: 1,
    },
    show: {
      prompt:
        "A softball player gets a hit 30% of at-bats. In 12 simulated 3-at-bat games using digits 0–2 for hits and 3–9 for outs, the trials read: 472, 819, 305, 664, 129, 738, 047, 551, 290, 883, 617, 945. In what fraction of these simulated games did the player get NO hits?",
      choices: [
        "4/12, or 1/3 of the games",
        "8/12, or 2/3 of the games",
        "3/12, or 1/4 of the games",
      ],
      correct: 0,
      rubric: {
        what: "designing and running simulations to generate empirical frequencies for compound events",
        notYet:
          "Miscounts digit ranges starting at 0 (assigning 0–2 for 20%) or mixes up the number of trials with the number of stages per trial.",
        partly:
          "Matches simple 50% or 1/6 devices accurately, yet needs support setting up 0–9 digit models or reading multi-digit trial strings.",
        yes: "Designs probability-matched random devices accurately, defines single trials clearly, and computes compound event estimates from simulated frequencies.",
      },
    },
  },
};
