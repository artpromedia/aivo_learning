/**
 * Wave 4 authored skill lessons — High School Math: Functions (37 skills).
 *
 * Compiled into `math-g9-functions-lessons-fall-2026.ts` by
 * `scripts/curriculum/k12-9-wave4-lesson-packs.mjs`.
 */
export const lessons = {
  // =========================================================================
  // BUILDING FUNCTIONS (HSF-BF — 9 skills)
  // =========================================================================

  "ccss.math.hsf.bf.a.1a": {
    materials:
      "context-to-rule modeling cards, input-output tables, recursion step strips, and dry-erase boards",
    teach:
      "Writing a function from a context starts with naming the input, the output, and their units. Check how the output changes at each step. A fixed addition or subtraction produces an explicit linear rule such as V(t) = 120 - 8t, while a fixed multiplier creates an exponential rule. When each new state combines a percent change with a constant inflow or outflow, a recursive rule like A(n) = 0.9A(n - 1) + 5 captures the repeatable process cleanly.",
    guided: {
      prompt:
        "A 3D printer starts with 950 grams of filament on a spool and uses 35 grams per printed bracket. Which explicit function models the remaining mass M(b) after b brackets?",
      choices: [
        "M(b) = 950 - 35b",
        "M(b) = 35b - 950",
        "M(b) = 950(0.65)^b",
      ],
      correct: 0,
      hint: "Start with 950 grams and subtract 35 grams for each bracket printed.",
    },
    practice: {
      prompt:
        "A laboratory culture begins with 400 cells and triples in population every 24 hours. Which explicit function gives the cell count C(d) after d days?",
      choices: [
        "C(d) = 400 + 3d",
        "C(d) = 400(3)^d",
        "C(d) = 3(400)^d",
      ],
      correct: 1,
    },
    sort: {
      prompt:
        "Match each quantitative situation on the left to the explicit or recursive function rule that describes it on the right.",
      pairs: [
        ["Starts at $180 and adds $24 each week", "S(w) = 180 + 24w"],
        ["Starts at 640 mg and halves every hour", "D(h) = 640(0.5)^h"],
        ["Starts at 50 and grows by 12% each year", "P(t) = 50(1.12)^t"],
        ["Keeps 80% of prior balance, then adds $15", "B(n) = 0.8B(n - 1) + 15"],
      ],
    },
    check: {
      prompt:
        "A rain cistern starts with 200 gallons. Each week evaporation removes 10% of the water present, and then a gutter adds 25 gallons. Which recursive process tracks W(n) with W(0) = 200?",
      choices: [
        "W(n) = 0.10W(n - 1) + 25",
        "W(n) = 0.90(W(n - 1) + 25)",
        "W(n) = 0.90W(n - 1) + 25",
      ],
      correct: 2,
    },
    reteach:
      "Test your candidate rule with a two-step table before finalizing it. Compute the output at step 0, step 1, and step 2 directly from the story first. For the rain cistern, step 0 is 200 gallons, removing 10% leaves 180 gallons, and adding 25 gallons gives 205 gallons at step 1. Plugging 200 into 0.90W(n - 1) + 25 produces 180 + 25 = 205, confirming both the multiplier and the order of operations.",
    transfer: {
      setting: "In a municipal transit office",
      prompt:
        "A monthly commuter card charges a $16 base fee plus $2.25 per rail ride for n rides. Which explicit function models total cost T(n), and what is T(12)?",
      choices: [
        "T(n) = 16 + 2.25n, giving $43.00",
        "T(n) = 2.25 + 16n, giving $194.25",
        "T(n) = 16(1.25)^n, giving $232.83",
      ],
      correct: 0,
    },
    show: {
      prompt:
        "A tank begins 80°C above room temperature. Each minute that gap drops to 75% of the prior minute's value, and then a heater adds 3°C. Which recursive rule models H(m) with H(0) = 80, and what is H(2)?",
      choices: [
        "H(m) = 0.25H(m - 1) + 3, giving H(2) = 8.75°C",
        "H(m) = 0.75H(m - 1) + 3, giving H(2) = 50.25°C",
        "H(m) = 0.75(H(m - 1) + 3), giving H(2) = 48.94°C",
      ],
      correct: 1,
      rubric: {
        what: "writing explicit and recursive function rules from quantitative contexts and evaluating multi-step outputs",
        notYet:
          "Swaps starting values with rates of change, or applies the percent lost instead of the percent retained in the recursive step.",
        partly:
          "Identifies whether the process is linear, exponential, or recursive, yet groups operations out of order or slips on the second iteration.",
        yes: "Builds accurate explicit and recursive function rules with clear variables and verifies multi-step outputs precisely.",
      },
    },
  },

  "ccss.math.hsf.bf.a.1b": {
    materials:
      "function-operation cards, revenue-cost-profit organizers, polynomial tiles, and graphing calculators",
    teach:
      "Standard functions combine through addition, subtraction, multiplication, and division to model richer situations. For instance, net profit subtracts cost from revenue: P(x) = R(x) - C(x). Multiplying unit price p(x) = 40 - 0.5x by quantity x produces quadratic revenue R(x) = 40x - 0.5x^2. Always wrap subtracted expressions in parentheses so every sign distributes properly, and note any input that makes a denominator equal to zero when dividing.",
    guided: {
      prompt:
        "A student band prints x shirts with revenue R(x) = 22x and production cost C(x) = 140 + 7x. What is the simplified profit function P(x) = R(x) - C(x)?",
      choices: [
        "P(x) = 15x + 140",
        "P(x) = 15x - 140",
        "P(x) = 29x - 140",
      ],
      correct: 1,
      hint: "Write 22x - (140 + 7x) and distribute the subtraction sign to both 140 and 7x.",
    },
    practice: {
      prompt:
        "An auditorium sets ticket price at p(x) = 32 - 0.2x dollars when x seats are filled, while concessions add K(x) = 6x dollars. Which rule gives combined revenue T(x) = x · p(x) + K(x)?",
      choices: [
        "T(x) = 32x - 0.2x^2 + 6",
        "T(x) = 38 - 0.2x",
        "T(x) = 38x - 0.2x^2",
      ],
      correct: 2,
    },
    sort: {
      prompt:
        "Match each combined quantity on the left to the arithmetic function combination that represents it on the right.",
      pairs: [
        ["Average cost per unit from total cost C(x) and units x", "C(x) / x"],
        ["Total household energy from solar S(t) plus grid G(t)", "S(t) + G(t)"],
        ["Net savings from monthly income I(m) minus bills E(m)", "I(m) - E(m)"],
        ["Rectangular area from length L(w) times width w", "w · L(w)"],
      ],
    },
    check: {
      prompt:
        "A warm drink cools according to W(t) = 22 + 50(0.8)^t degrees Celsius, while room air stays constant at E(t) = 22. Find the excess-temperature function (W - E)(t) and its value at t = 2.",
      choices: [
        "50(0.8)^t, giving 32°C at t = 2",
        "44 + 50(0.8)^t, giving 76°C at t = 2",
        "50(0.8)^t - 22, giving 10°C at t = 2",
      ],
      correct: 0,
    },
    reteach:
      "When combining two functions algebraically, verify your simplified formula with one easy numerical input. Pick x = 10 for the band shirts: R(10) = 220 and C(10) = 140 + 70 = 210, so profit must equal 220 - 210 = 10 dollars. Testing 15(10) + 140 gives 290, which exposes a missed negative sign immediately, while 15(10) - 140 = 10 matches the numerical check.",
    transfer: {
      setting: "In a solar microgrid control room",
      prompt:
        "Daytime generation is S(t) = 180 + 40t - 5t^2 kilowatts and community demand is D(t) = 110 + 15t kilowatts for 0 ≤ t ≤ 8. Find the surplus rule (S - D)(t) and evaluate it at t = 3.",
      choices: [
        "70 + 55t - 5t^2, giving 190 kW",
        "70 + 25t - 5t^2, giving 100 kW",
        "290 + 25t - 5t^2, giving 320 kW",
      ],
      correct: 1,
    },
    show: {
      prompt:
        "Given f(x) = x^2 + 4x and g(x) = 2x + 8, express the quotient function (f / g)(x) in lowest terms and state its domain restriction.",
      choices: [
        "x / 2 with no domain restriction",
        "x + 2 with restriction x ≠ -4",
        "x / 2 with restriction x ≠ -4",
      ],
      correct: 2,
      rubric: {
        what: "combining standard functions with arithmetic operations and tracking domain restrictions",
        notYet:
          "Combines unlike terms, omits distribution of a minus sign across parentheses, or divides terms without factoring common factors.",
        partly:
          "Performs sums, differences, products, and quotients of functions cleanly, yet overlooks denominator restrictions after canceling common factors.",
        yes: "Builds, simplifies, and evaluates sums, differences, products, and quotients of functions accurately while stating all domain restrictions.",
      },
    },
  },

  "ccss.math.hsf.bf.a.1c": {
    materials:
      "two-stage function-machine cards, nested substitution templates, color-coded markers, and dry-erase boards",
    teach:
      "Function composition links two rules in sequence so the output of the inner rule becomes the input of the outer rule, written (f ∘ g)(x) = f(g(x)). Order matters because f(g(x)) rarely equals g(f(x)). With f(u) = 3u - 4 and g(x) = x^2 + 1, evaluating f(g(2)) runs g(2) = 5 first and then f(5) = 11, whereas g(f(2)) runs f(2) = 2 first and gives g(2) = 5. Algebraically, replace the variable in the outer rule with the entire inner rule inside parentheses.",
    guided: {
      prompt:
        "Let f(x) = 4x - 5 and g(x) = x^2 + 3. Compute the exact composite output f(g(2)).",
      choices: ["12", "21", "23"],
      correct: 2,
      hint: "Compute the inner value g(2) first, and then substitute that single number into f.",
    },
    practice: {
      prompt:
        "For p(x) = 2x + 7 and q(x) = x - 4, which simplified algebraic expression equals the composition p(q(x))?",
      choices: ["2x - 1", "2x + 3", "2x - 11"],
      correct: 0,
    },
    sort: {
      prompt:
        "For f(x) = x + 6 and g(x) = 3x, match each composite notation on the left to its exact value or simplified rule on the right.",
      pairs: [
        ["f(g(4))", "18"],
        ["g(f(4))", "30"],
        ["f(g(x))", "3x + 6"],
        ["g(f(x))", "3x + 18"],
      ],
    },
    check: {
      prompt:
        "Given h(x) = x^2 - 1 and k(x) = 2x + 3, find the expanded polynomial expression for (h ∘ k)(x).",
      choices: ["2x^2 + 1", "4x^2 + 12x + 8", "4x^2 + 8"],
      correct: 1,
    },
    reteach:
      "Picture composition as a two-station assembly line with arrows pointing from right to left inside f(g(x)). Write the outer rule with an empty box in place of its input: h([ ]) = ([ ])^2 - 1. Drop the entire inner expression 2x + 3 into the box to get (2x + 3)^2 - 1, then expand (2x + 3)(2x + 3) carefully as 4x^2 + 12x + 9 before subtracting 1.",
    transfer: {
      setting: "At a retail pricing desk",
      prompt:
        "A store subtracts a $30 coupon first via D(p) = p - 30 and then applies 8% sales tax via T(c) = 1.08c. Which composite rule gives the final price for a $250 tablet, and what is that total?",
      choices: [
        "D(T(p)) = 1.08p - 30, giving $240.00",
        "T(D(p)) = 0.92(p - 30), giving $202.40",
        "T(D(p)) = 1.08(p - 30), giving $237.60",
      ],
      correct: 2,
    },
    show: {
      prompt:
        "An oil sheen's radius in meters after t minutes is r(t) = 3t + 2, and its circular area is A(r) = πr^2. What does A(r(t)) represent, and what is its exact value at t = 4?",
      choices: [
        "Area as a function of time, equal to 196π square meters",
        "Radius as a function of area, equal to 14π meters",
        "Area as a function of time, equal to 148π square meters",
      ],
      correct: 0,
      rubric: {
        what: "composing functions numerically, algebraically, and in applied two-stage contexts",
        notYet:
          "Multiplies f(x) by g(x) instead of nesting them, or reverses the order of inner and outer functions.",
        partly:
          "Evaluates numerical compositions accurately, yet omits parentheses or cross terms when simplifying algebraic compositions.",
        yes: "Composes functions in the stated order numerically and algebraically, interpreting intermediate and final units clearly.",
      },
    },
  },

  "ccss.math.hsf.bf.a.2": {
    materials:
      "arithmetic and geometric sequence decks, constant-difference and ratio tables, graphing calculators, and dry-erase boards",
    teach:
      "Arithmetic sequences advance by adding a fixed common difference d, whereas geometric sequences advance by multiplying by a fixed common ratio r. Starting at a_1, an arithmetic sequence has recursive form a_n = a_(n-1) + d and explicit form a_n = a_1 + (n - 1)d. A geometric sequence has recursive form g_n = r · g_(n-1) and explicit form g_n = g_1 · r^(n - 1). Writing (n - 1) ensures that substituting n = 1 reproduces the first term immediately.",
    guided: {
      prompt:
        "An arithmetic sequence is defined recursively by a_1 = 14 and a_n = a_(n-1) + 6 for n ≥ 2. Which explicit formula produces the identical sequence?",
      choices: [
        "a_n = 14 + 6(n - 1)",
        "a_n = 14(6)^(n - 1)",
        "a_n = 6 + 14(n - 1)",
      ],
      correct: 0,
      hint: "Keep a_1 = 14 as the starting term and multiply the common difference 6 by (n - 1).",
    },
    practice: {
      prompt:
        "A geometric sequence begins with the terms 5, 15, 45, 135 for n = 1, 2, 3, 4. Which explicit formula defines g_n, and what is the fifth term g_5?",
      choices: [
        "g_n = 5(3)^n, giving g_5 = 1,215",
        "g_n = 5(3)^(n - 1), giving g_5 = 405",
        "g_n = 5 + 10(n - 1), giving g_5 = 45",
      ],
      correct: 1,
    },
    sort: {
      prompt:
        "Match each recursive sequence definition (for n ≥ 2) on the left to its equivalent explicit formula on the right.",
      pairs: [
        ["a_1 = 9, a_n = a_(n-1) - 4", "a_n = 9 - 4(n - 1)"],
        ["g_1 = 80, g_n = 0.5g_(n-1)", "g_n = 80(0.5)^(n - 1)"],
        ["a_1 = -3, a_n = a_(n-1) + 7", "a_n = -3 + 7(n - 1)"],
        ["g_1 = 2, g_n = 4g_(n-1)", "g_n = 2(4)^(n - 1)"],
      ],
    },
    check: {
      prompt:
        "A concert hall has 28 seats in Row 1, and every subsequent row adds 4 seats. Which pair gives BOTH a valid recursive rule and a simplified explicit rule for s_n?",
      choices: [
        "s_n = s_(n-1) + 4 and s_n = 4n + 28",
        "s_n = 4s_(n-1) and s_n = 28(4)^(n - 1)",
        "s_n = s_(n-1) + 4 and s_n = 4n + 24",
      ],
      correct: 2,
    },
    reteach:
      "Count the number of steps taken from term 1 to term n: moving from term 1 to term 5 takes only 4 hops, not 5. That is why explicit rules starting at n = 1 always use (n - 1) steps of +d or ×r. Always plug n = 1 and n = 2 into your finished explicit formula—for the concert hall, 4(1) + 24 = 28 and 4(2) + 24 = 32 confirm both Row 1 and Row 2 instantly.",
    transfer: {
      setting: "In a sports rehabilitation clinic",
      prompt:
        "A therapy ball dropped from 160 cm rebounds to 75% of its prior height on each bounce, so Bounce 1 reaches h_1 = 120 cm. Which explicit rule gives h_n, and what is h_3?",
      choices: [
        "h_n = 120(0.75)^(n - 1), giving 67.5 cm",
        "h_n = 160(0.75)^(n - 1), giving 90.0 cm",
        "h_n = 120 - 40(n - 1), giving 40.0 cm",
      ],
      correct: 0,
    },
    show: {
      prompt:
        "A savings schedule deposits $250 in Month 1 and raises each subsequent monthly deposit by $30. Identify the recursive rule, explicit rule, and Month 10 deposit d_10.",
      choices: [
        "d_n = d_(n-1) + 30 and d_n = 250 + 30n, giving $550",
        "d_n = d_(n-1) + 30 and d_n = 250 + 30(n - 1), giving $520",
        "d_n = 1.30d_(n-1) and d_n = 250(1.30)^(n - 1), giving $2,651",
      ],
      correct: 1,
      rubric: {
        what: "translating arithmetic and geometric contexts between recursive and explicit sequence formulas",
        notYet:
          "Confuses additive arithmetic change with multiplicative geometric change, or omits the initial term when writing a recursive rule.",
        partly:
          "Identifies common differences and ratios accurately, yet uses n instead of (n - 1) in the explicit rule and shifts term indices by one.",
        yes: "Writes matching recursive and explicit formulas for both arithmetic and geometric sequences and verifies term values accurately.",
      },
    },
  },

  "ccss.math.hsf.bf.b.3": {
    materials:
      "transparent graph transformation overlays, coordinate grids, symmetry mirrors, and graphing calculators",
    teach:
      "Changes outside the parentheses of f(x) alter outputs vertically, while changes inside alter inputs horizontally in the reverse algebraic direction. Adding k outside shifts f(x) + k vertically, while f(x + h) shifts h units left when h > 0. Multiplying outside by k scales vertically and reflects over the x-axis when k < 0, whereas f(bx) compresses horizontally by 1/b when b > 1. Testing input reversal reveals symmetry: even functions satisfy f(-x) = f(x) across the y-axis, and odd functions satisfy f(-x) = -f(x) through the origin.",
    guided: {
      prompt:
        "Compared with the parent graph y = f(x), how does the transformed graph y = f(x - 4) + 3 translate every point (a, b)?",
      choices: [
        "4 units left and 3 units up",
        "4 units right and 3 units up",
        "4 units right and 3 units down",
      ],
      correct: 1,
      hint: "Find what new x makes x - 4 equal the original input a, and then add 3 to the output.",
    },
    practice: {
      prompt:
        "The graph of y = g(x) passes through the anchor point (6, 5). Which point must lie on the transformed graph y = -2g(3x)?",
      choices: ["(18, -10)", "(2, 10)", "(2, -10)"],
      correct: 2,
    },
    sort: {
      prompt:
        "Match each algebraic transformation or symmetry condition on the left to its exact geometric effect on the right.",
      pairs: [
        ["y = f(x) - 5", "Shifts the graph 5 units down"],
        ["y = f(x + 5)", "Shifts the graph 5 units left"],
        ["y = f(2x)", "Compresses horizontally by factor 1/2"],
        ["f(-x) = f(x) for all x", "Even symmetry across the y-axis"],
      ],
    },
    check: {
      prompt:
        "Test p(-x) to classify the polynomial function p(x) = x^3 - 5x as even, odd, or neither.",
      choices: [
        "Odd, because p(-x) simplifies to -p(x)",
        "Even, because p(-x) simplifies to p(x)",
        "Neither, because the signs do not match either test",
      ],
      correct: 0,
    },
    reteach:
      "Track one anchor point with a simple input-matching equation whenever a change appears inside the parentheses. For y = -2g(3x) and original point (6, 5), set the inner expression 3x equal to 6 to find x = 2. Because g(3 · 2) = g(6) = 5, the new y-value is -2(5) = -10, placing the image at (2, -10) without guessing which way to scale.",
    transfer: {
      setting: "In an acoustics signal lab",
      prompt:
        "A reference waveform V(t) reaches a peak at (4, 6). A processor doubles its height and delays the signal by 2 milliseconds via A(t) = 2V(t - 2). Where does that peak move on the graph of A(t)?",
      choices: ["(2, 12)", "(6, 12)", "(6, 3)"],
      correct: 1,
    },
    show: {
      prompt:
        "Starting from f(x) = x^2, shift the parabola 3 units left, reflect it across the x-axis, and shift it 7 units up. Which rule gives this image, and how is q(x) = x^4 - 3x^2 + 1 classified?",
      choices: [
        "-(x - 3)^2 + 7, and q(x) is an odd function",
        "-(x + 3)^2 - 7, and q(x) is neither even nor odd",
        "-(x + 3)^2 + 7, and q(x) is an even function",
      ],
      correct: 2,
      rubric: {
        what: "predicting and writing graph transformations and classifying even or odd symmetry algebraically",
        notYet:
          "Shifts horizontal translations in the same sign direction as written inside parentheses, or guesses even/odd status from a single exponent.",
        partly:
          "Applies vertical shifts and stretches accurately, yet reverses horizontal scaling factors or makes sign errors testing f(-x).",
        yes: "Tracks point images under shifts, stretches, compressions, and reflections accurately and proves even or odd symmetry via f(-x).",
      },
    },
  },

  "ccss.math.hsf.bf.b.4": {
    materials:
      "inverse-operation flowcharts, algebraic solving mats, composition check cards, and dry-erase boards",
    teach:
      "An inverse function f^-1 reverses the action of an invertible function f, returning every output y back to its original input x. To build f^-1(x) from y = f(x), solve the equation for x in terms of y and then rename variables so the input is x. For example, y = 3x - 7 solves to x = (y + 7)/3, giving f^-1(x) = (x + 7)/3. Always verify a proposed inverse g by composition: both f(g(x)) = x and g(f(x)) = x must simplify identically to x.",
    guided: {
      prompt:
        "Solve y = 5x + 10 for x and swap variables to find the inverse function f^-1(x) of f(x) = 5x + 10.",
      choices: [
        "f^-1(x) = (x + 10) / 5",
        "f^-1(x) = (x / 5) - 10",
        "f^-1(x) = (x - 10) / 5",
      ],
      correct: 2,
      hint: "Undo adding 10 first by subtracting 10 from both sides, then divide the entire difference by 5.",
    },
    practice: {
      prompt:
        "Find the inverse function f^-1(x) for the cubic rule f(x) = 2x^3 - 16.",
      choices: [
        "f^-1(x) = ∛((x + 16) / 2)",
        "f^-1(x) = (∛x + 16) / 2",
        "f^-1(x) = ∛((x - 16) / 2)",
      ],
      correct: 0,
    },
    sort: {
      prompt:
        "Match each invertible function on the left to its exact inverse expression on the right.",
      pairs: [
        ["f(x) = 4x - 8", "f^-1(x) = (x + 8) / 4"],
        ["f(x) = x^3 + 5", "f^-1(x) = ∛(x - 5)"],
        ["f(x) = (x + 2) / 3", "f^-1(x) = 3x - 2"],
        ["f(x) = 1 / (x - 1), x ≠ 1", "f^-1(x) = (1 / x) + 1, x ≠ 0"],
      ],
    },
    check: {
      prompt:
        "To verify whether g(x) = (x + 9) / 4 is the inverse of h(x) = 4x - 9, a student evaluates h(g(x)) and g(h(x)). Which outcome proves they are true inverses?",
      choices: [
        "Both compositions simplify to the constant 1",
        "Both h(g(x)) and g(h(x)) simplify identically to x",
        "Checking the single number h(g(0)) = 0 proves all inputs",
      ],
      correct: 1,
    },
    reteach:
      "Unwrap a function from the outside in, just like undressing shoes before socks. For f(x) = 2x^3 - 16, the forward steps are cube x, multiply by 2, and subtract 16. The inverse runs those three steps in exact reverse order: add 16, divide by 2, and take the cube root, giving ∛((x + 16)/2). Plug in x = 3 forward to get 38, then plug 38 into your inverse to verify you land back on 3.",
    transfer: {
      setting: "In a meteorology station",
      prompt:
        "Fahrenheit temperature relates to Celsius via F(C) = (9/5)C + 32. Derive the inverse function C(F) and compute the Celsius equivalent of 68°F.",
      choices: [
        "C(F) = (5/9)F - 32, giving 5.8°C",
        "C(F) = (9/5)(F - 32), giving 64.8°C",
        "C(F) = (5/9)(F - 32), giving 20°C",
      ],
      correct: 2,
    },
    show: {
      prompt:
        "Find the inverse of the rational function r(x) = (x + 3) / (x - 2) for x ≠ 2, and evaluate r^-1(6).",
      choices: [
        "r^-1(x) = (2x + 3) / (x - 1), and r^-1(6) = 3",
        "r^-1(x) = (x - 2) / (x + 3), and r^-1(6) = 4/9",
        "r^-1(x) = (2x - 3) / (x + 1), and r^-1(6) = 9/7",
      ],
      correct: 0,
      rubric: {
        what: "solving for algebraic inverse expressions and verifying inverse pairs by composition",
        notYet:
          "Takes the multiplicative reciprocal 1/f(x) instead of solving for x, or reverses operations in the forward order.",
        partly:
          "Finds inverses of two-step linear functions cleanly, yet makes algebraic slips collecting x terms in rational or cubic inverses.",
        yes: "Derives exact algebraic inverses for linear, cubic, and simple rational rules and confirms them with composition.",
      },
    },
  },

  "ccss.math.hsf.bf.b.4c": {
    materials:
      "coordinate grids with y = x reflection lines, input-output table cards, tracing paper, and colored pencils",
    teach:
      "Even without an algebraic equation, you can read inverse values straight from a table or graph of a one-to-one function f. Because f^-1(b) = a means f(a) = b, locate the given number in the output row (or on the vertical y-axis) and trace back to its unique paired input x. On a coordinate plane, swapping every ordered pair (a, b) to (b, a) reflects the entire graph across the diagonal line y = x. Always treat the superscript in f^-1(b) as inverse lookup, never as a negative exponent.",
    guided: {
      prompt:
        "A one-to-one function f contains the table pairs (-2, 7), (0, 4), (3, -1), and (5, -6). What is the exact value of f^-1(-1)?",
      choices: ["x = 3", "x = -1", "x = 1/3"],
      correct: 0,
      hint: "Find the ordered pair whose second coordinate (output) equals -1, then read its first coordinate.",
    },
    practice: {
      prompt:
        "The graph of an invertible function g passes through (-4, 2), (1, 5), and (6, 9). Which ordered pair must lie on the graph of y = g^-1(x), and what is g^-1(5)?",
      choices: [
        "(1, -5) and g^-1(5) = -1",
        "(5, 1) and g^-1(5) = 1",
        "(1, 1/5) and g^-1(5) = 1/5",
      ],
      correct: 1,
    },
    sort: {
      prompt:
        "A one-to-one function table lists h(-3) = 10, h(0) = 4, h(2) = -2, and h(5) = -8. Match each expression on the left to its exact value on the right.",
      pairs: [
        ["h^-1(10)", "x = -3"],
        ["h^-1(-8)", "x = 5"],
        ["h(2)", "y = -2"],
        ["h^-1(4)", "x = 0"],
      ],
    },
    check: {
      prompt:
        "An invertible table records p(1) = 8, p(4) = 11, and p(8) = 19. Evaluate the sum p^-1(8) + p(1).",
      choices: ["Sum is 27", "Sum is 8.125", "Sum is 9"],
      correct: 2,
    },
    reteach:
      "Draw two labeled columns—Input x on the left and Output f(x) on the right—with arrows pointing left to right for f and right to left for f^-1. For p(1) = 8 and p(8) = 19, asking for p^-1(8) means starting at 8 in the RIGHT column and following the reverse arrow back to 1 on the left. Only after reading p^-1(8) = 1 do you add p(1) = 8 to get 9.",
    transfer: {
      setting: "In a materials testing lab",
      prompt:
        "A calibration table records sensor voltage V as an invertible function of load L in newtons: V(50) = 1.2, V(100) = 2.4, V(150) = 3.6, and V(200) = 4.8. What does V^-1(3.6) equal and signify?",
      choices: [
        "150 newtons, the applied load that produces a 3.6-volt reading",
        "3.6 volts, the voltage measured when 150 newtons is applied",
        "0.28 newtons, the multiplicative reciprocal of 3.6 volts",
      ],
      correct: 0,
    },
    show: {
      prompt:
        "A strictly increasing graph of m passes through (-2, -5), (0, 1), (3, 7), and (7, 15). Find m^-1(7) and name the mirror line relating the graphs of m and m^-1.",
      choices: [
        "m^-1(7) = 15, reflected across the x-axis",
        "m^-1(7) = 3, reflected across the line y = x",
        "m^-1(7) = 1/15, reflected across the y-axis",
      ],
      correct: 1,
      rubric: {
        what: "reading inverse values from tables and graphs and interpreting coordinate swaps across y = x",
        notYet:
          "Evaluates f(b) instead of f^-1(b), or computes 1/f(b) by misreading inverse notation as a reciprocal exponent.",
        partly:
          "Reads single inverse table entries accurately, yet misinterprets swapped units in context or names the wrong reflection axis.",
        yes: "Recovers inverse inputs cleanly from tables and graphs, swaps ordered pairs across y = x, and explains units in reverse.",
      },
    },
  },

  "ccss.math.hsf.bf.b.4d": {
    materials:
      "horizontal-line test strips, parabola branch masks, coordinate grids, and graphing calculators",
    teach:
      "A function lacks an inverse function whenever two distinct inputs produce the same output, meaning a horizontal line intersects its graph more than once. For example, f(x) = (x - 2)^2 + 1 maps both x = 0 and x = 4 to y = 5. Restricting the domain to a single monotonic branch starting at the vertex, such as x ≥ 2, makes f strictly increasing and invertible with f^-1(x) = 2 + √(x - 1) on x ≥ 1. Always match the sign in front of the square root to the domain branch you chose.",
    guided: {
      prompt:
        "The parabola f(x) = (x + 3)^2 - 4 has its vertex at (-3, -4). Which domain restriction makes f invertible while preserving its full range [-4, ∞)?",
      choices: ["x ≥ -4", "x ≥ -3", "x ≥ 0"],
      correct: 1,
      hint: "Start the domain at the x-coordinate of the vertex so every output is reached once.",
    },
    practice: {
      prompt:
        "Suppose g(x) = x^2 + 5 is restricted to the left branch x ≤ 0. Which rule defines its inverse function g^-1(x) for x ≥ 5?",
      choices: [
        "g^-1(x) = √(x - 5)",
        "g^-1(x) = √(x + 5)",
        "g^-1(x) = -√(x - 5)",
      ],
      correct: 2,
    },
    sort: {
      prompt:
        "Match each non-invertible function on the left to a maximal single branch starting at its turning point that makes it one-to-one on the right.",
      pairs: [
        ["f(x) = (x - 5)^2 + 2", "x ≥ 5"],
        ["f(x) = |x + 4| - 1", "x ≥ -4"],
        ["f(x) = -(x - 1)^2 + 9", "x ≤ 1"],
        ["f(x) = x^2 - 7", "x ≥ 0"],
      ],
    },
    check: {
      prompt:
        "Why does restricting h(x) = (x - 4)^2 to x ≥ 0 still fail to produce an invertible function?",
      choices: [
        "Inputs on both sides of x = 4, like 2 and 6, still share output 4",
        "Outputs become negative whenever x lies between 0 and 4",
        "Squaring rules cannot be inverted on any positive interval",
      ],
      correct: 0,
    },
    reteach:
      "Cover one half of a parabola's graph with a sheet of paper along its vertical axis of symmetry x = h. Whichever half remains uncovered passes the horizontal-line test because it moves purely upward or purely downward. Remember that the restricted domain of f becomes the RANGE of f^-1—so if you kept x ≤ 0 for g(x) = x^2 + 5, your inverse must output nonpositive numbers, forcing the minus sign in g^-1(x) = -√(x - 5).",
    transfer: {
      setting: "In a highway braking study",
      prompt:
        "Stopping distance on dry pavement follows d(v) = 0.05v^2 meters for speed v in km/h. Which physical domain restriction makes d invertible, and what is d^-1(180)?",
      choices: [
        "v ≥ 0, giving d^-1(180) = 1,800 km/h",
        "v ≥ 0, giving d^-1(180) = 60 km/h",
        "v ≤ 0, giving d^-1(180) = -60 km/h",
      ],
      correct: 1,
    },
    show: {
      prompt:
        "Restrict k(x) = (x - 6)^2 + 2 to the branch x ≥ 6, then state both the inverse formula k^-1(x) and the domain of k^-1.",
      choices: [
        "k^-1(x) = 6 - √(x - 2) for x ≥ 2",
        "k^-1(x) = 6 + √(x + 2) for x ≥ -2",
        "k^-1(x) = 6 + √(x - 2) for x ≥ 2",
      ],
      correct: 2,
      rubric: {
        what: "restricting domains of non-invertible functions to monotonic branches and writing matching inverse rules",
        notYet:
          "Restricts at x ≥ 0 regardless of vertex location, or uses the y-coordinate of the vertex as the domain cutoff.",
        partly:
          "Chooses a valid monotonic domain starting at the vertex, yet pairs a left branch with the positive square root or misstates the inverse domain.",
        yes: "Selects a maximal one-to-one domain at the turning point, matches the inverse sign to the chosen branch, and states the swapped domain accurately.",
      },
    },
  },

  "ccss.math.hsf.bf.b.5": {
    materials:
      "exponential-logarithm flip cards, base-exponent conversion charts, scientific calculators, and dry-erase boards",
    teach:
      "For any positive base b ≠ 1, the logarithmic function y = log_b(x) (for x > 0) is the exact inverse of y = b^x. Writing log_b(x) = y expresses the same relationship as b^y = x: a logarithm returns the exponent required on base b to equal x. Because inverses cancel, log_b(b^u) = u and b^(log_b(v)) = v for v > 0. For instance, log_2(32) = 5 since 2^5 = 32, and log_3(x - 1) = 4 rewrites directly as x - 1 = 3^4 = 81, giving x = 82.",
    guided: {
      prompt:
        "Rewrite the logarithmic equation log_4(64) = 3 in its equivalent exponential form.",
      choices: ["3^4 = 64", "64^3 = 4", "4^3 = 64"],
      correct: 2,
      hint: "Keep 4 as the base, use the logarithm's output 3 as the exponent, and set the power equal to 64.",
    },
    practice: {
      prompt:
        "Use the inverse relationship between base-5 exponentials and logarithms to solve log_5(2x + 1) = 3.",
      choices: ["x = 62", "x = 7", "x = 121"],
      correct: 0,
    },
    sort: {
      prompt:
        "Match each exponential or logarithmic expression on the left to its exact numerical value on the right.",
      pairs: [
        ["log_2(1/8)", "Value -3"],
        ["10^(log_10(47))", "Value 47"],
        ["log_9(3)", "Value 1/2"],
        ["ln(e^6)", "Value 6"],
      ],
    },
    check: {
      prompt:
        "Isolate the power of 10 and apply base-10 logarithms to solve 2 · 10^(x - 3) = 200.",
      choices: ["x = 2", "x = 5", "x = 103"],
      correct: 1,
    },
    reteach:
      "Memorize one short chant: a log IS an exponent. Whenever you see log_b(M) = E, draw a small curved arrow starting at base b, sweeping across the equals sign to pick up exponent E, and landing on M: b^E = M. Applying that sweep to log_5(2x + 1) = 3 produces 5^3 = 2x + 1 immediately, turning a logarithm problem into a routine linear equation 125 = 2x + 1.",
    transfer: {
      setting: "In a chemistry titration lab",
      prompt:
        "Solution acidity follows pH = -log_10([H+]), where [H+] is hydrogen-ion molarity. If a vinegar solution has pH = 3, what is its molarity [H+]?",
      choices: [
        "10^3 = 1,000 mol/L",
        "-10^3 = -1,000 mol/L",
        "10^-3 = 0.001 mol/L",
      ],
      correct: 2,
    },
    show: {
      prompt:
        "Solve 3 · 2^(x + 1) = 96 for x, and simplify log_7(7^(2x - 5)) using the inverse relationship between exponents and logarithms.",
      choices: [
        "x = 4, and log_7(7^(2x - 5)) = 2x - 5",
        "x = 5, and log_7(7^(2x - 5)) = 7(2x - 5)",
        "x = 15, and log_7(7^(2x - 5)) = 2x - 5",
      ],
      correct: 0,
      rubric: {
        what: "converting between exponential and logarithmic forms and solving equations using inverse cancellation",
        notYet:
          "Multiplies the base by the logarithm value instead of raising the base to that exponent, or combines coefficient and base before isolating.",
        partly:
          "Converts simple numerical logs to exponents cleanly, yet makes sign or isolation slips when solving multi-step exponential or logarithmic equations.",
        yes: "Uses inverse exponent-logarithm properties fluently to rewrite expressions, simplify nested forms, and solve contextual equations.",
      },
    },
  },

  // =========================================================================
  // INTERPRETING FUNCTIONS (HSF-IF — 14 skills)
  // =========================================================================

  "ccss.math.hsf.if.a.1": {
    materials:
      "mapping diagram boards, vertical-line test rulers, ordered-pair sort decks, and coordinate grids",
    teach:
      "A function pairs every element of its domain (inputs) with exactly one element of its range (outputs). Multiple distinct inputs may share the same output—like f(-3) = 9 and f(3) = 9—without breaking the rule. What violates the definition is a single input producing two different outputs, visible on a graph whenever a vertical line hits two or more points. For any function f, f(x) denotes the single output paired with input x, and the graph is the set of all points (x, f(x)).",
    guided: {
      prompt:
        "Which set of ordered pairs defines y as a function of x?",
      choices: [
        "{(-2, 5), (0, 5), (3, 1), (4, -2)}",
        "{(1, 4), (2, 7), (1, -3), (5, 0)}",
        "{(0, 2), (0, -2), (3, 6), (6, 9)}",
      ],
      correct: 0,
      hint: "Scan the x-coordinates in each set: a repeated y-value is allowed, but a repeated x-value with different y-values is not.",
    },
    practice: {
      prompt:
        "The point (-3, 11) lies on the graph of a function f. Which conclusion is guaranteed by the definition of a function?",
      choices: [
        "f(11) = -3 must also hold for every function",
        "f(-3) = 11, and no other point on the graph has x = -3",
        "No other point on the graph can have y = 11",
      ],
      correct: 1,
    },
    sort: {
      prompt:
        "Classify each relation on the left as a function or not a function on the right.",
      pairs: [
        ["{(1, 6), (2, 6), (3, 6), (4, 6)}", "Function (one output per input)"],
        ["{(4, 2), (4, -2), (9, 3), (9, -3)}", "Not a function (repeated input splits)"],
        ["y = x^2 - 4 for all real x", "Function (one output per input)"],
        ["x^2 + y^2 = 25 (complete circle)", "Not a function (repeated input splits)"],
      ],
    },
    check: {
      prompt:
        "Why does the equation x = y^2 fail to define y as a function of x on x ≥ 0?",
      choices: [
        "Because x cannot take negative values among real numbers",
        "Because y = 0 corresponds to only a single x-value",
        "Because input x = 9 yields two outputs, y = 3 and y = -3",
      ],
      correct: 2,
    },
    reteach:
      "Think of a vending machine where each button code is an input and the snack dropped is the output. Two different buttons may both dispense pretzels (repeated output is fine), because pressing any button still gives one predictable result. If one button unpredictably drops pretzels sometimes and chips other times (one input yielding two outputs), the machine is not a function.",
    transfer: {
      setting: "In a campus ID database",
      prompt:
        "A registrar table assigns each student ID number to exactly one homeroom advisor, while twenty students share the same advisor. Which mapping is a function?",
      choices: [
        "Advisor is a function of student ID, while student ID is not a function of advisor",
        "Both directions are functions because every student has an advisor listed",
        "Neither direction is a function because multiple students share an advisor",
      ],
      correct: 0,
    },
    show: {
      prompt:
        "A relation consists of the four pairs (-1, 4), (2, 7), (5, 4), and (k, 9). Which condition on k guarantees the relation is a function, and what is its range if k = 8?",
      choices: [
        "k ≠ 4 and k ≠ 7, giving range {-1, 2, 5, 8}",
        "k ∉ {-1, 2, 5}, giving range {4, 7, 9}",
        "k ≠ 9, giving range {4, 7, 9}",
      ],
      correct: 1,
      rubric: {
        what: "verifying the one-output-per-input function definition and linking (x, f(x)) pairs to domain, range, and graphs",
        notYet:
          "Rejects valid functions whenever two inputs share a y-value, or swaps domain elements with range elements.",
        partly:
          "Applies the vertical-line test to graphs accurately, yet confuses which coordinate repeats in sets of ordered pairs or real-world mappings.",
        yes: "Distinguishes functions from non-functions across tables, equations, graphs, and contexts while stating domain and range accurately.",
      },
    },
  },

  "ccss.math.hsf.if.a.2": {
    materials:
      "function-notation substitution cards, contextual interpretation mats, scientific calculators, and dry-erase boards",
    teach:
      "In function notation f(x), f names the rule, x is the input, and f(x) is the resulting output—it never represents f multiplied by x. To evaluate f(a), substitute a inside parentheses everywhere x occurs and simplify carefully: for g(x) = -2x^2 + 5x, g(-3) = -2(-3)^2 + 5(-3) = -18 - 15 = -33. In applied contexts, interpreting a statement like C(40) = 185 means naming both the input with its unit and the output with its unit clearly.",
    guided: {
      prompt:
        "Substitute x = -2 carefully to evaluate f(-2) for f(x) = 3x^2 - 4x + 1.",
      choices: ["f(-2) = 5", "f(-2) = 21", "f(-2) = -3"],
      correct: 1,
      hint: "Compute (-2)^2 = +4 first, and watch the double negative in -4(-2).",
    },
    practice: {
      prompt:
        "Let B(t) give a smartphone's remaining battery percentage t hours after being unplugged. What does the equation B(6) = 35 signify?",
      choices: [
        "The battery drains 35% of its charge every 6 hours",
        "After 35 hours unplugged, the battery has 6% left",
        "After 6 hours unplugged, the battery has 35% charge left",
      ],
      correct: 2,
    },
    sort: {
      prompt:
        "Let W(m) be the water depth in centimeters m minutes after opening a tank drain. Match each function statement on the left to its meaning on the right.",
      pairs: [
        ["W(0) = 90", "Initial water depth before draining is 90 cm"],
        ["W(15) = 0", "The tank empties completely at 15 minutes"],
        ["W(4) > W(8)", "Water is deeper at 4 minutes than at 8 minutes"],
        ["W(10) = 25", "Water depth reaches 25 cm after 10 minutes"],
      ],
    },
    check: {
      prompt:
        "For the rational rule h(x) = (5x - 2) / (x + 3), evaluate h(2) and state which real number is excluded from its domain.",
      choices: [
        "h(2) = 8/5, and x = -3 is excluded",
        "h(2) = 8/5, and x = 2/5 is excluded",
        "h(2) = 3/5, and x = -3 is excluded",
      ],
      correct: 0,
    },
    reteach:
      "Translate every function statement using the sentence frame: 'When [input variable] equals [number inside parentheses] [input units], [output quantity] equals [number after equals sign] [output units].' For negative algebraic inputs, write empty parentheses first—f( ) = 3( )^2 - 4( ) + 1—and drop -2 into every pair of parentheses before squaring or multiplying.",
    transfer: {
      setting: "At an urban bike-share kiosk",
      prompt:
        "Ride fee R(m) in dollars for m minutes (with m ≥ 10) is R(m) = 3 + 0.25(m - 10). Evaluate R(34) and explain what solving R(m) = 12 determines.",
      choices: [
        "R(34) = $11.50; R(m) = 12 finds the fee for a 12-minute ride",
        "R(34) = $9.00; R(m) = 12 finds the ride length that costs $12",
        "R(34) = $9.00; R(m) = 12 finds the fee for a 12-minute ride",
      ],
      correct: 1,
    },
    show: {
      prompt:
        "A drone's altitude in meters t seconds after liftoff is p(t) = -4t^2 + 24t + 5. Evaluate p(4) - p(1) and interpret that difference.",
      choices: [
        "-12 meters, meaning the drone is 12 meters lower at t = 4 than at t = 1",
        "37 meters, meaning the drone climbed 37 meters from t = 1 to t = 4",
        "12 meters, meaning the drone is 12 meters higher at t = 4 than at t = 1",
      ],
      correct: 2,
      rubric: {
        what: "evaluating functions accurately in function notation and interpreting input-output statements with units",
        notYet:
          "Multiplies the function output by the input variable, squares negative numbers as negative results, or reverses input and output meanings.",
        partly:
          "Evaluates positive numerical inputs cleanly, yet makes sign slips on negative inputs or confuses evaluating f(c) with solving f(x) = c.",
        yes: "Evaluates polynomial and rational functions accurately with proper order of operations and interprets function notation clearly in context.",
      },
    },
  },

  "ccss.math.hsf.if.a.3": {
    materials:
      "discrete dot-plot grids, recursive step-trace tables, Fibonacci tile strips, and graphing calculators",
    teach:
      "Every sequence is a function whose domain is a subset of the integers, usually {1, 2, 3, ...} or {0, 1, 2, ...}. Because fractional term indices like n = 2.5 do not exist, a sequence graphs as isolated points (n, f(n)) rather than a connected curve. Sequences can be defined explicitly from position n or recursively from prior outputs—for example, the Fibonacci sequence sets f(1) = 1, f(2) = 1, and f(n) = f(n - 1) + f(n - 2) for integers n ≥ 3.",
    guided: {
      prompt:
        "A sequence is defined recursively by f(1) = 4 and f(n) = 2f(n - 1) - 1 for integers n ≥ 2. Compute the fourth term f(4).",
      choices: ["f(4) = 7", "f(4) = 13", "f(4) = 25"],
      correct: 2,
      hint: "Compute each term in order: f(2) uses f(1) = 4, f(3) uses f(2), and f(4) uses f(3).",
    },
    practice: {
      prompt:
        "Why is the graph of the sequence a(n) = 3n + 2 (for integers n ≥ 1) drawn as discrete points rather than a continuous line?",
      choices: [
        "Its domain consists only of positive integers, leaving non-integer inputs undefined",
        "Linear functions with positive slopes cannot be graphed continuously",
        "Recursive formulas never satisfy the function definition between integers",
      ],
      correct: 0,
    },
    sort: {
      prompt:
        "Match each sequence component on the left to its exact function-theory description on the right.",
      pairs: [
        ["Positive integer indices n ≥ 1", "Domain (a subset of the integers)"],
        ["Ordered list of term outputs a(n)", "Range of the sequence function"],
        ["f(1) = 3, f(n) = f(n - 1) + 5", "Recursive rule referencing prior output"],
        ["f(n) = 5n - 2 for integers n ≥ 1", "Explicit rule evaluated directly from n"],
      ],
    },
    check: {
      prompt:
        "A Fibonacci-type sequence follows F(1) = 2, F(2) = 3, and F(n) = F(n - 1) + F(n - 2) for integers n ≥ 3. What is F(6)?",
      choices: ["13", "21", "34"],
      correct: 1,
    },
    reteach:
      "Watch out for the most common recursion slip: in f(n) = 2f(n - 1) - 1, the symbol f(n - 1) stands for the PREVIOUS OUTPUT, not the index n - 1. Write a two-column table with n on the left and f(n) on the right so your eye always grabs the previous row's right-hand value: f(1) = 4 → f(2) = 2(4) - 1 = 7 → f(3) = 2(7) - 1 = 13 → f(4) = 2(13) - 1 = 25.",
    transfer: {
      setting: "In a warehouse inventory schedule",
      prompt:
        "Stock is counted only at the end of each whole month n ≥ 0, starting with S(0) = 500 crates and following S(n) = S(n - 1) - 65 while stock remains nonnegative. State the domain and S(4).",
      choices: [
        "All real numbers n ≥ 0, with S(4) = 240 crates",
        "Positive integers n ≥ 1, with S(4) = 305 crates",
        "Nonnegative integers 0 ≤ n ≤ 7, with S(4) = 240 crates",
      ],
      correct: 2,
    },
    show: {
      prompt:
        "For the recursive sequence u(0) = 10 and u(n) = 0.5u(n - 1) + 4 (integers n ≥ 1), calculate u(3) and state the domain of u.",
      choices: [
        "u(3) = 8.25, with domain integers n ≥ 0",
        "u(3) = 8.50, with domain all real numbers x ≥ 0",
        "u(3) = 5.50, with domain integers n ≥ 1",
      ],
      correct: 0,
      rubric: {
        what: "treating sequences as integer-domain functions and tracing recursive definitions accurately",
        notYet:
          "Plugs the index n directly into f(n - 1) instead of using the prior term value, or connects sequence points into a solid line.",
        partly:
          "Computes consecutive recursive terms accurately, yet misstates the integer domain or stops one term early.",
        yes: "Evaluates recursive and explicit sequences step by step and describes their integer-subset domains precisely.",
      },
    },
  },

  "ccss.math.hsf.if.b.4.sketch": {
    materials:
      "key-feature checklist strips, laminated coordinate sketch boards, interval-notation cards, and colored markers",
    teach:
      "Every graph tells a quantitative story through key features: intercepts mark starting values and zero crossings, increasing and decreasing intervals show direction of motion, and relative maxima or minima mark turning peaks and valleys. Keep positive versus increasing completely separate—a curve below the x-axis has negative outputs f(x) < 0 yet is increasing whenever it climbs left to right. Symmetry, periodicity, and end behavior complete a faithful sketch from a table or description.",
    guided: {
      prompt:
        "A temperature curve T(h) begins at (0, -4), rises to cross the horizontal axis at (3, 0), peaks at (7, 5), and drops back to (11, 0). On which interval is T(h) BOTH negative and increasing?",
      choices: ["0 < h < 3", "3 < h < 7", "7 < h < 11"],
      correct: 0,
      hint: "Look for where the curve sits below the h-axis while still moving upward from left to right.",
    },
    practice: {
      prompt:
        "A smooth function table lists f(-2) = 1, f(0) = -3, f(2) = -7, f(4) = -3, and f(6) = 1. Which sketch features match this data?",
      choices: [
        "Relative maximum at (2, -7) with symmetry about x = 0",
        "Relative minimum at (2, -7) with symmetry about x = 2",
        "Always decreasing with y-intercept at (0, 1)",
      ],
      correct: 1,
    },
    sort: {
      prompt:
        "Match each visual graph behavior on the left to its formal mathematical key-feature label on the right.",
      pairs: [
        ["Graph lies strictly below the x-axis", "Negative interval, f(x) < 0"],
        ["Graph climbs moving left to right", "Increasing interval"],
        ["Wave pattern repeats identically every 12 units", "Periodic with period 12"],
        ["Curve changes from rising to falling at (5, 18)", "Relative maximum at (5, 18)"],
      ],
    },
    check: {
      prompt:
        "As x → -∞, f(x) → +∞; the smooth curve crosses the x-axis at x = -2, reaches its sole turning point—a relative minimum—at (1, -6), crosses again at x = 4, and rises toward +∞ as x → +∞. Where is f(x) decreasing?",
      choices: ["(-2, 4)", "(1, ∞)", "(-∞, 1)"],
      correct: 2,
    },
    reteach:
      "Always trace a graph strictly from LEFT to RIGHT with a pencil while checking two independent questions: 'Is my pencil above or below the x-axis?' (positive vs. negative) and 'Is my pencil moving up or down?' (increasing vs. decreasing). Notice that interval answers for increasing, decreasing, positive, and negative ALWAYS use x-values from the horizontal axis, never y-values.",
    transfer: {
      setting: "At a coastal harbor gauge",
      prompt:
        "Tide level above mean sea level starts at high tide +1.8 m at t = 0 h, drops to low tide -1.8 m at t = 6 h, returns to +1.8 m at t = 12 h, and repeats every 12 hours. Which features match a sketch on 0 ≤ t ≤ 24?",
      choices: [
        "Period 12 hours, relative minima at t = 6 and t = 18, and zeros at t = 3, 9, 15, 21",
        "Period 6 hours, relative minima at t = 3 and t = 9, and no horizontal-axis zeros",
        "Period 24 hours, always decreasing from t = 0 to t = 12, and one peak at t = 12",
      ],
      correct: 0,
    },
    show: {
      prompt:
        "A survey drone takes off from (0, 0), climbs to a peak at (4, 60), dips to hover over a site at (8, 10), rises to a second peak at (11, 45), and lands at (15, 0). Which summary correctly captures its turning points and positive interval?",
      choices: [
        "One relative maximum at (4, 60) and positive only on (0, 8)",
        "Relative maxima at (4, 60) and (11, 45), relative minimum at (8, 10), positive on (0, 15)",
        "Relative minimum at (15, 0) and decreasing throughout the interval (8, 11)",
      ],
      correct: 1,
      rubric: {
        what: "interpreting and sketching intercepts, monotonicity, sign intervals, extrema, symmetry, and periodicity",
        notYet:
          "Reports y-values instead of x-intervals for increasing or decreasing behavior, or equates negative outputs with decreasing slopes.",
        partly:
          "Identifies intercepts and extrema cleanly, yet blurs positive/negative intervals with increasing/decreasing intervals.",
        yes: "Distinguishes sign, direction, turning points, symmetry, and periodicity accurately across verbal descriptions, tables, and sketches.",
      },
    },
  },

  "ccss.math.hsf.if.b.5": {
    materials:
      "domain-projection rulers, discrete-vs-continuous sorting cards, real-world constraint mats, and graphing calculators",
    teach:
      "A function's algebraic domain contains all real numbers that produce defined real outputs—excluding zeros in denominators and negative radicands under even roots. In real-world modeling, the contextual domain narrows further: counts of people or items require nonnegative integers, while elapsed time or length cannot be negative and ends once a supply hits zero. On a graph, project every point vertically onto the x-axis, noting solid dots (included), open circles (excluded), and isolated points (discrete).",
    guided: {
      prompt:
        "A print shop charges C(n) = 45 + 1.50n dollars to print n event programs, with press capacity limited to at most 500 programs per order. What is the contextual domain of C(n)?",
      choices: [
        "All real numbers n ≥ 0",
        "Whole numbers 0 ≤ n ≤ 500",
        "Real numbers 45 ≤ n ≤ 795",
      ],
      correct: 1,
      hint: "Consider whether fractional programs can be printed and what the minimum and maximum order sizes are.",
    },
    practice: {
      prompt:
        "A continuous graphed curve starts at a closed dot (-3, 4) and ends at an open circle (5, -2). Which inequality describes its domain?",
      choices: ["-2 < x ≤ 4", "-3 < x ≤ 5", "-3 ≤ x < 5"],
      correct: 2,
    },
    sort: {
      prompt:
        "Match each function or quantitative scenario on the left to its appropriate domain on the right.",
      pairs: [
        ["Number of whole chairs built with materials for up to 30", "Integers from 0 to 30"],
        ["Elapsed burn time t (in seconds) of a 6-second rocket stage", "Real numbers 0 ≤ t ≤ 6"],
        ["Algebraic function f(x) = √(x - 5) without context", "Real numbers x ≥ 5"],
        ["Algebraic function g(x) = 12 / (x - 4) without context", "All real numbers except x = 4"],
      ],
    },
    check: {
      prompt:
        "A reservoir holds 480 cubic meters of water and drains steadily via V(t) = 480 - 16t, where t is hours. What is the realistic domain for t until the reservoir runs empty?",
      choices: ["0 ≤ t ≤ 30", "0 ≤ t ≤ 480", "t ≥ 0 with no upper bound"],
      correct: 0,
    },
    reteach:
      "Check three gates whenever choosing a contextual domain: Gate 1 asks whether negative inputs make sense; Gate 2 asks whether fractional inputs make sense (discrete integers vs. continuous reals); Gate 3 asks when the OUTPUT hits a physical boundary like zero. For V(t) = 480 - 16t, setting 480 - 16t = 0 finds t = 30 hours, capping the realistic domain cleanly at 0 ≤ t ≤ 30.",
    transfer: {
      setting: "In a civil engineering design review",
      prompt:
        "A rectangular park enclosure uses 120 meters of fencing, giving area A(w) = w(60 - w) for width w meters. Which real-number domain for w keeps both side lengths strictly positive?",
      choices: ["0 ≤ w ≤ 120", "0 < w < 60", "w > 0"],
      correct: 1,
    },
    show: {
      prompt:
        "A ball launched upward follows h(t) = -16t^2 + 64t feet until returning to ground level. Determine the contextual domain of h(t) and explain why t = 5 lies outside it.",
      choices: [
        "0 ≤ t ≤ 64, because 64 feet per second is the launch speed",
        "All real numbers t ≥ 0, because quadratic formulas accept every real input",
        "0 ≤ t ≤ 4, because at t = 5 the formula gives -80 feet after landing",
      ],
      correct: 2,
      rubric: {
        what: "determining algebraic, graphical, and realistic contextual domains including discrete vs. continuous constraints",
        notYet:
          "Reports the range instead of the domain, or assigns all real numbers to contexts that stop at zero or count discrete items.",
        partly:
          "Finds lower bounds like t ≥ 0 accurately, yet omits the upper cutoff where outputs become physically impossible or swaps open and closed endpoints.",
        yes: "Matches discrete vs. continuous domains, endpoint inclusivity, and contextual upper and lower limits precisely to graphs and equations.",
      },
    },
  },

  "ccss.math.hsf.if.b.6": {
    materials:
      "secant-line transparent straightedges, difference-quotient work mats, data tables, and graphing calculators",
    teach:
      "The average rate of change of a function f over [a, b] equals the net change in output divided by the net change in input: (f(b) - f(a)) / (b - a). Visually, this ratio is the slope of the secant line connecting (a, f(a)) and (b, f(b)). While linear functions have one constant rate everywhere, nonlinear curves change at different average rates across different intervals. For example, for f(x) = x^2 on [1, 4], the average rate is (16 - 1)/(4 - 1) = 15/3 = 5 output units per input unit.",
    guided: {
      prompt:
        "Calculate the average rate of change of f(x) = x^2 + 3x over the closed interval [2, 6].",
      choices: ["44", "16", "11"],
      correct: 2,
      hint: "Evaluate f(6) and f(2) first, then divide their difference f(6) - f(2) by 6 - 2.",
    },
    practice: {
      prompt:
        "A survey table records a glacier's terminus elevation in meters: E(2000) = 1,840, E(2010) = 1,795, and E(2020) = 1,720. What is the average rate of change of E from 2000 to 2020?",
      choices: [
        "-6 meters per year",
        "+6 meters per year",
        "-7.5 meters per year",
      ],
      correct: 0,
    },
    sort: {
      prompt:
        "Match each function and interval on the left to its exact average rate of change on the right.",
      pairs: [
        ["f(x) = 2^x on [1, 4]", "Rate 14/3"],
        ["g(x) = 3x^2 on [0, 3]", "Rate 9"],
        ["h(x) = -5x + 12 on [2, 9]", "Rate -5"],
        ["p(x) = √x on [4, 16]", "Rate 1/6"],
      ],
    },
    check: {
      prompt:
        "A graphed curve passes cleanly through (-1, 8) and (3, -4). What is the slope of the secant line representing the average rate of change on [-1, 3]?",
      choices: ["Slope -6", "Slope -3", "Slope 3"],
      correct: 1,
    },
    reteach:
      "Always write the two endpoints as ordered pairs (a, f(a)) and (b, f(b)) stacked vertically before subtracting. Subtracting bottom minus top in BOTH columns prevents sign mismatches and reminds you to divide by (b - a). For (-1, 8) and (3, -4), the y-change is -4 - 8 = -12 and the x-change is 3 - (-1) = +4, yielding -12 / 4 = -3.",
    transfer: {
      setting: "In a battery charging test",
      prompt:
        "A scooter battery charges according to Q(t) = 100 - 100(0.5)^t percent after t hours. Find the average charging rate over [0, 2] hours with correct units.",
      choices: [
        "75 percentage points per hour",
        "25 percentage points per hour",
        "37.5 percentage points per hour",
      ],
      correct: 2,
    },
    show: {
      prompt:
        "Water volume in a cistern obeys V(t) = 2t^3 - 6t + 40 liters at t minutes. Calculate the average rate of change over [1, 4] and interpret the sign.",
      choices: [
        "+36 liters per minute, meaning volume rises by 36 L per minute on average",
        "+108 liters per minute, representing total volume added across those 3 minutes",
        "+27 liters per minute, dividing net volume gained by the endpoint t = 4",
      ],
      correct: 0,
      rubric: {
        what: "computing and interpreting average rates of change across formulas, tables, and graphs",
        notYet:
          "Computes total output change f(b) - f(a) without dividing by b - a, or inverts the fraction as (b - a)/(f(b) - f(a)).",
        partly:
          "Applies the difference quotient correctly on positive inputs, yet makes sign slips subtracting negative coordinates or omits rate units.",
        yes: "Evaluates (f(b) - f(a))/(b - a) accurately across equations, tables, and graphs and interprets both sign and units in context.",
      },
    },
  },

  "ccss.math.hsf.if.c.7": {
    materials:
      "key-feature graphing mats, vertex-and-intercept reference cards, piecewise endpoint stickers, and graphing calculators",
    teach:
      "Graphing functions accurately starts by locating anchor points that fix the curve's shape. For a linear rule f(x) = mx + b, plot the y-intercept (0, b) and x-intercept (-b/m, 0). For a quadratic rule f(x) = ax^2 + bx + c, locate the axis of symmetry x = -b/(2a), evaluate the vertex (a minimum when a > 0 or maximum when a < 0), and mark all intercepts. For exponential and piecewise rules, label horizontal asymptotes and open versus closed boundary circles explicitly.",
    guided: {
      prompt:
        "Identify the vertex (noting maximum or minimum) and all intercepts of the quadratic function f(x) = x^2 - 6x + 5.",
      choices: [
        "Minimum at (3, -4), x-intercepts (1, 0) and (5, 0), y-intercept (0, 5)",
        "Maximum at (-3, -4), x-intercepts (-1, 0) and (-5, 0), y-intercept (0, 5)",
        "Minimum at (3, 5), x-intercepts (1, 0) and (5, 0), y-intercept (0, -4)",
      ],
      correct: 0,
      hint: "Compute x = -b/(2a) = 6/2 = 3 for the vertex, factor x^2 - 6x + 5 for x-intercepts, and evaluate f(0) for the y-intercept.",
    },
    practice: {
      prompt:
        "Determine the x-intercept and y-intercept of the linear function g(x) = -(3/4)x + 6.",
      choices: [
        "x-intercept (6, 0) and y-intercept (0, 8)",
        "x-intercept (8, 0) and y-intercept (0, 6)",
        "x-intercept (-8, 0) and y-intercept (0, 6)",
      ],
      correct: 1,
    },
    sort: {
      prompt:
        "Match each function on the left to its exact key graphing features on the right.",
      pairs: [
        ["f(x) = -2(x - 1)^2 + 18", "Maximum at (1, 18), zeros at -2 and 4"],
        ["f(x) = 3(2)^x - 6", "y-intercept (0, -3), asymptote y = -6"],
        ["f(x) = 4x - 12", "x-intercept (3, 0), y-intercept (0, -12)"],
        ["f(x) = |x + 2| - 3", "Minimum at (-2, -3), zeros at -5 and 1"],
      ],
    },
    check: {
      prompt:
        "Consider the piecewise function p(x) = 2x + 1 for x < 2, and p(x) = 9 - x for x ≥ 2. What endpoints appear on the graph at x = 2?",
      choices: [
        "A single closed dot at (2, 5) joining both pieces",
        "A closed dot at (2, 5) and an open circle at (2, 7)",
        "An open circle at (2, 5) and a closed dot at (2, 7)",
      ],
      correct: 2,
    },
    reteach:
      "Treat each intercept as setting the OTHER coordinate to zero: plug x = 0 to get the y-intercept, and set y = 0 to solve for x-intercepts. On piecewise rules, plug the boundary value x = 2 into BOTH branches—even the strict inequality branch x < 2—so you know exactly where the open circle stops (2, 5) and where the closed dot begins (2, 7).",
    transfer: {
      setting: "At an archery physics range",
      prompt:
        "An arrow's trajectory height in meters at horizontal distance x meters is h(x) = -0.02x^2 + 1.2x + 1.5. What is its maximum height, and at what distance x does it peak?",
      choices: [
        "Maximum height 19.5 meters at x = 30 meters",
        "Maximum height 1.5 meters at x = 30 meters",
        "Maximum height 19.5 meters at x = 60 meters",
      ],
      correct: 0,
    },
    show: {
      prompt:
        "For q(x) = -x^2 + 4x + 12, state the vertex (with maximum or minimum), the y-intercept, and both x-intercepts.",
      choices: [
        "Minimum (2, 16), y-intercept (0, 12), x-intercepts (-6, 0) and (2, 0)",
        "Maximum (2, 16), y-intercept (0, 12), x-intercepts (-2, 0) and (6, 0)",
        "Maximum (-2, 16), y-intercept (0, 12), x-intercepts (-2, 0) and (6, 0)",
      ],
      correct: 1,
      rubric: {
        what: "locating intercepts, extrema, asymptotes, and boundary endpoints to graph linear, quadratic, exponential, and piecewise functions",
        notYet:
          "Confuses x- and y-intercepts, uses +b/(2a) instead of -b/(2a) for the vertex, or omits open/closed circles on piecewise splits.",
        partly:
          "Finds linear intercepts and parabola vertices accurately, yet makes sign slips factoring negative leading coefficients or locating exponential asymptotes.",
        yes: "Determines intercepts, maxima/minima, asymptotes, and piecewise boundary markers accurately to construct complete function graphs.",
      },
    },
  },

  "ccss.math.hsf.if.c.7b.roots": {
    materials:
      "square-root and cube-root anchor tables, coordinate grids, domain-shading strips, and graphing calculators",
    teach:
      "Square-root and cube-root graphs behave differently because even roots restrict inputs while odd roots allow all real numbers. For f(x) = a√(x - h) + k, the radicand must satisfy x - h ≥ 0, creating a single endpoint at (h, k); evaluating inputs where x - h ∈ {0, 1, 4, 9} yields clean integer points. For g(x) = a∛(x - h) + k, every real input is allowed, producing an S-shaped curve centered at symmetry point (h, k) with clean points where x - h ∈ {-8, -1, 0, 1, 8}.",
    guided: {
      prompt:
        "Identify the starting endpoint, domain, and range of the square-root function f(x) = √(x - 3) + 2.",
      choices: [
        "Endpoint (-3, 2), domain x ≥ -3, range y ≥ 2",
        "Endpoint (3, 2), domain x ≥ 3, range y ≥ 2",
        "Endpoint (3, 2), domain all reals, range y ≥ 2",
      ],
      correct: 1,
      hint: "Set x - 3 ≥ 0 to find the smallest allowed input, then substitute that x-value to get the endpoint's y-coordinate.",
    },
    practice: {
      prompt:
        "Which triple of lattice points lies on the cube-root graph g(x) = ∛(x + 1) - 4?",
      choices: [
        "(-9, -2), (-1, -4), (7, -6)",
        "(0, -4), (1, -3), (8, -2)",
        "(-9, -6), (-1, -4), (7, -2)",
      ],
      correct: 2,
    },
    sort: {
      prompt:
        "Match each root function on the left to its exact domain and range on the right.",
      pairs: [
        ["f(x) = -√(x + 2) + 5", "Domain x ≥ -2, range y ≤ 5"],
        ["f(x) = √(x - 4) - 1", "Domain x ≥ 4, range y ≥ -1"],
        ["f(x) = 2∛(x - 3) + 1", "Domain all reals, range all reals"],
        ["f(x) = √(6 - x)", "Domain x ≤ 6, range y ≥ 0"],
      ],
    },
    check: {
      prompt:
        "Determine the starting endpoint and exact x-intercept of h(x) = -2√(x + 5) + 6.",
      choices: [
        "Endpoint (-5, 6) and x-intercept (4, 0)",
        "Endpoint (5, 6) and x-intercept (14, 0)",
        "Endpoint (-5, 6) and x-intercept (-2, 0)",
      ],
      correct: 0,
    },
    reteach:
      "Pick smart x-values by working backward from perfect squares or perfect cubes. For g(x) = ∛(x + 1) - 4, ask which x makes x + 1 equal -8, 0, and +8: those are x = -9, -1, and 7. Taking cube roots gives -2, 0, and +2, and subtracting 4 gives exact outputs -6, -4, and -2—no decimals needed.",
    transfer: {
      setting: "In a pendulum physics lab",
      prompt:
        "A pendulum's swing period in seconds for length L meters is approximated by T(L) = 2√L. Which anchor points (L, T) belong on 0 ≤ L ≤ 9, and how does the curve's steepness evolve as L grows?",
      choices: [
        "(0, 0), (1, 2), (4, 8), (9, 18); the curve grows steeper as L increases",
        "(0, 0), (1, 2), (4, 4), (9, 6); the curve rises while flattening as L increases",
        "(0, 2), (1, 4), (4, 6), (9, 8); the curve rises with constant linear slope",
      ],
      correct: 1,
    },
    show: {
      prompt:
        "Compare r(x) = √(x - 1) - 3 and c(x) = ∛(x - 1) - 3 by stating each function's domain and exact x-intercept.",
      choices: [
        "Both have domain x ≥ 1, with zeros at x = 10 and x = 28",
        "r has domain x ≥ 1 and zero x = 4; c has all real inputs and zero x = 10",
        "r has domain x ≥ 1 and zero x = 10; c has all real inputs and zero x = 28",
      ],
      correct: 2,
      rubric: {
        what: "graphing square-root and cube-root functions using endpoints, symmetry points, domains, ranges, and exact anchor points",
        notYet:
          "Extends square-root curves past their endpoint into invalid inputs, or restricts cube-root curves to positive inputs only.",
        partly:
          "Identifies domains and endpoints accurately, yet makes sign slips on reflected ranges or miscomputes x-intercepts when isolating radicals.",
        yes: "Distinguishes square-root and cube-root domains and shapes accurately, generating exact anchor points and intercepts.",
      },
    },
  },

  "ccss.math.hsf.if.c.7c": {
    materials:
      "polynomial factor strips, multiplicity bounce-vs-cross cards, end-behavior arrow tiles, and graphing calculators",
    teach:
      "A polynomial's factored form and leading term completely outline its graph. Each factor (x - r)^m yields a real zero at x = r: odd multiplicity m means the curve crosses the x-axis, while even multiplicity m means it touches the axis and turns back. The leading term a_n x^n dictates end behavior: even degree sends both tails in the same direction (up if a_n > 0, down if a_n < 0), whereas odd degree sends the left and right tails in opposite directions.",
    guided: {
      prompt:
        "For P(x) = (x + 3)(x - 1)^2, name the real zeros and describe how the graph behaves at each zero.",
      choices: [
        "Crosses at x = 3 and bounces at x = -1",
        "Crosses the x-axis at both x = -3 and x = 1",
        "Crosses at x = -3 and touches without crossing at x = 1",
      ],
      correct: 2,
      hint: "Set each factor to zero to locate the intercepts, then check whether each exponent is odd (cross) or even (bounce).",
    },
    practice: {
      prompt:
        "Identify the leading term and end behavior of the factored polynomial Q(x) = -2x(x - 4)^2(x + 1).",
      choices: [
        "Leading term -2x^4; falls toward -∞ on both the left and right",
        "Leading term -2x^3; rises on the left and falls on the right",
        "Leading term 2x^4; rises toward +∞ on both the left and right",
      ],
      correct: 0,
    },
    sort: {
      prompt:
        "Match each factored polynomial on the left to its exact end behavior on the right.",
      pairs: [
        ["f(x) = 3(x - 2)(x + 1)(x - 5)", "Down on the left, up on the right"],
        ["f(x) = -(x + 4)^2(x - 1)", "Up on the left, down on the right"],
        ["f(x) = 2x^2(x - 3)^2", "Up on both the left and right"],
        ["f(x) = -x^2(x + 2)(x - 6)", "Down on both the left and right"],
      ],
    },
    check: {
      prompt:
        "Factor R(x) = x^3 - 4x^2 + 4x completely to find its zeros, their multiplicities, and the y-intercept.",
      choices: [
        "Crosses at x = 0 and crosses at x = 2, with y-intercept (0, 4)",
        "Crosses at x = 0 and bounces at x = 2, with y-intercept (0, 0)",
        "Bounces at x = 0 and crosses at x = -2, with y-intercept (0, 0)",
      ],
      correct: 1,
    },
    reteach:
      "You never have to multiply out a whole factored polynomial just to find its leading term. Take only the highest power from each factor and multiply them together: in -2x(x - 4)^2(x + 1), multiply -2 · x · x^2 · x = -2x^4. Because degree 4 is even and -2 is negative, plugging in a huge positive or huge negative x always gives a large negative output—so both tails point downward.",
    transfer: {
      setting: "In a packaging engineering studio",
      prompt:
        "An open tray formed by cutting x-inch corner squares from a 12 in × 12 in sheet has volume V(x) = x(12 - 2x)^2. Identify the polynomial's zeros, its behavior at x = 6, and V(2).",
      choices: [
        "Zeros 0 and 12; crosses at x = 6; V(2) = 64 in^3",
        "Zeros 0 and 6; crosses at x = 6; V(2) = 160 in^3",
        "Zeros 0 and 6; touches without crossing at x = 6; V(2) = 128 in^3",
      ],
      correct: 2,
    },
    show: {
      prompt:
        "Analyze T(x) = -(x + 2)(x - 3)^2(x - 5): determine its degree, end behavior, y-intercept, and which zero produces a bounce.",
      choices: [
        "Degree 4 falling both ends, y-intercept (0, 90), bounces at x = 3",
        "Degree 4 rising both ends, y-intercept (0, -90), bounces at x = 3",
        "Degree 3 rising left and falling right, y-intercept (0, 90), bounces at x = 5",
      ],
      correct: 0,
      rubric: {
        what: "sketching polynomial functions from factored zeros, multiplicities, y-intercepts, and leading-term end behavior",
        notYet:
          "Counts distinct factors instead of summing multiplicities for the degree, or reads factor signs without setting factors to zero.",
        partly:
          "Finds zeros and end behavior accurately, yet overlooks even-multiplicity bounces or drops a negative sign when evaluating the y-intercept.",
        yes: "Combines zeros, multiplicities, y-intercept, and leading-term end behavior seamlessly to sketch factored polynomial curves.",
      },
    },
  },

  "ccss.math.hsf.if.c.7d": {
    materials:
      "rational-factor cancellation boards, dashed asymptote strips, hole-marker stickers, and graphing calculators",
    teach:
      "Graphing a rational function R(x) = N(x) / D(x) begins by factoring numerator and denominator completely before canceling anything. A factor (x - c) present in both top and bottom creates a removable hole at x = c (evaluate the reduced rule at c to find its y-coordinate), whereas uncancelled denominator zeros create vertical asymptotes and uncancelled numerator zeros yield x-intercepts. Compare degrees for end behavior: top smaller gives horizontal asymptote y = 0, equal degrees give the ratio of leading coefficients, and top larger by 1 yields a slant asymptote.",
    guided: {
      prompt:
        "Factor f(x) = (x^2 - 9) / (x^2 - x - 6) completely to identify its hole, vertical asymptote, and x-intercept.",
      choices: [
        "Hole at x = 3, vertical asymptote x = -2, x-intercept (-3, 0)",
        "Vertical asymptotes x = 3 and x = -2, x-intercepts (3, 0) and (-3, 0)",
        "Hole at x = -2, vertical asymptote x = 3, x-intercept (3, 0)",
      ],
      correct: 0,
      hint: "Factor the numerator as (x - 3)(x + 3) and denominator as (x - 3)(x + 2) before checking which factor cancels.",
    },
    practice: {
      prompt:
        "Find the horizontal asymptote and vertical asymptotes of g(x) = (6x^2 + 5) / (2x^2 - 8).",
      choices: [
        "Horizontal asymptote y = 0; vertical asymptote x = 4",
        "Horizontal asymptote y = 3; vertical asymptotes x = -2 and x = 2",
        "Horizontal asymptote y = -5/8; vertical asymptotes x = -2 and x = 2",
      ],
      correct: 1,
    },
    sort: {
      prompt:
        "Match each rational function on the left to its exact end-behavior asymptote on the right.",
      pairs: [
        ["f(x) = (4x + 1) / (x^2 + 9)", "Horizontal asymptote y = 0"],
        ["f(x) = (10x^2 - 3) / (5x^2 + 1)", "Horizontal asymptote y = 2"],
        ["f(x) = (x^2 + 3x + 1) / x", "Slant asymptote y = x + 3"],
        ["f(x) = (-3x + 7) / (x - 2)", "Horizontal asymptote y = -3"],
      ],
    },
    check: {
      prompt:
        "Find the exact ordered-pair coordinates of the removable hole in the graph of h(x) = (x^2 - 4x) / (x^2 - 16).",
      choices: ["(4, 0)", "(-4, 1/2)", "(4, 1/2)"],
      correct: 2,
    },
    reteach:
      "Follow a strict three-step order for every rational graph: Step 1, factor numerator and denominator; Step 2, circle any matching top-and-bottom factor as a HOLE and plug its root into the leftover reduced fraction for the hole's y-value; Step 3, read remaining denominator zeros as vertical asymptotes and remaining numerator zeros as x-intercepts. For (x^2 - 4x)/(x^2 - 16), canceling (x - 4) leaves x/(x + 4), so plugging in x = 4 gives 4/8 = 1/2 and places the hole at (4, 1/2).",
    transfer: {
      setting: "In a chemical dilution tank",
      prompt:
        "Brine at 0.4 kg/L flows into a 50-liter tank of pure water so salt concentration after t minutes is C(t) = 2t / (50 + 5t). What is its horizontal asymptote, and what does it indicate?",
      choices: [
        "y = 0.4, meaning salt concentration approaches 0.4 kg/L over long time",
        "y = 0, meaning salt eventually washes completely out of the tank",
        "y = 2, meaning salt concentration stabilizes near 2 kg/L",
      ],
      correct: 0,
    },
    show: {
      prompt:
        "For R(x) = 2(x - 1)(x + 4) / ((x + 4)(x - 3)), state the hole's x-value, vertical asymptote, x-intercept, and horizontal asymptote.",
      choices: [
        "Hole x = 3, VA x = -4, x-intercept (1, 0), HA y = 1",
        "Hole x = -4, VA x = 3, x-intercept (1, 0), HA y = 2",
        "No hole, VAs x = -4 and x = 3, x-intercept (1, 0), HA y = 2",
      ],
      correct: 1,
      rubric: {
        what: "identifying zeros, removable holes, vertical asymptotes, and end-behavior asymptotes of rational functions",
        notYet:
          "Marks canceled factors as vertical asymptotes or x-intercepts, or divides constant terms instead of leading coefficients for horizontal asymptotes.",
        partly:
          "Finds vertical and horizontal asymptotes accurately, yet omits the y-coordinate of a hole or misses degree comparisons for slant asymptotes.",
        yes: "Factors rational rules systematically to separate holes, vertical asymptotes, zeros, and horizontal or slant end behavior cleanly.",
      },
    },
  },

  "ccss.math.hsf.if.c.7e.logarithms": {
    materials:
      "exponential-and-logarithmic overlay grids, dashed vertical-asymptote guides, base-power tables, and graphing calculators",
    teach:
      "A logarithmic graph f(x) = a log_b(x - h) + k (with b > 1) reflects an exponential curve across y = x, turning a horizontal asymptote into a vertical asymptote at x = h. Because real logarithms accept only strictly positive arguments, the domain is x > h while the range covers all real numbers. Sketch cleanly by drawing the dashed line x = h first, then choosing inputs where x - h = 1 (making log_b(1) = 0) and x - h = b (making log_b(b) = 1). For y = log_2(x - 3) + 1, the asymptote is x = 3 with anchor points (4, 1) and (5, 2).",
    guided: {
      prompt:
        "State the vertical asymptote, domain, and x-intercept of the logarithmic function f(x) = log_3(x - 2).",
      choices: [
        "Vertical asymptote x = -2, domain x > -2, x-intercept (-1, 0)",
        "Vertical asymptote x = 2, domain x > 2, x-intercept (3, 0)",
        "Horizontal asymptote y = 2, domain all reals, y-intercept (0, 2)",
      ],
      correct: 1,
      hint: "Require x - 2 > 0 for the domain and asymptote, then solve x - 2 = 3^0 = 1 for the x-intercept.",
    },
    practice: {
      prompt:
        "Which vertical asymptote and pair of exact anchor points lie on the graph of g(x) = log_2(x + 4) - 1?",
      choices: [
        "Asymptote x = 4, points (5, -1) and (6, 0)",
        "Asymptote x = -4, points (-4, -1) and (-2, 1)",
        "Asymptote x = -4, points (-3, -1) and (-2, 0)",
      ],
      correct: 2,
    },
    sort: {
      prompt:
        "Match each logarithmic rule on the left to its exact vertical asymptote and x-intercept on the right.",
      pairs: [
        ["f(x) = log_5(x)", "Asymptote x = 0, x-intercept (1, 0)"],
        ["f(x) = log_2(x - 5)", "Asymptote x = 5, x-intercept (6, 0)"],
        ["f(x) = log_10(x) - 2", "Asymptote x = 0, x-intercept (100, 0)"],
        ["f(x) = ln(x + 1)", "Asymptote x = -1, x-intercept (0, 0)"],
      ],
    },
    check: {
      prompt:
        "Describe the end behavior of h(x) = log_4(x - 1) as x approaches 1 from the right (x → 1+) and as x → +∞.",
      choices: [
        "As x → 1+, h(x) → -∞; as x → +∞, h(x) → +∞",
        "As x → 1+, h(x) → 0; as x → +∞, h(x) → 4",
        "As x → 1+, h(x) → +∞; as x → +∞, h(x) → 0",
      ],
      correct: 0,
    },
    reteach:
      "Build a two-point table directly from the definition of log_b without guessing decimals. Set the inside argument equal to 1 (gives log = 0) and equal to the base b (gives log = 1). For g(x) = log_2(x + 4) - 1, setting x + 4 = 1 gives x = -3 and y = 0 - 1 = -1, while setting x + 4 = 2 gives x = -2 and y = 1 - 1 = 0, anchoring the curve right beside the asymptote x = -4.",
    transfer: {
      setting: "In a concert-hall acoustics study",
      prompt:
        "Relative sound level in decibels is L(I) = 10 log_10(I) for intensity ratio I > 0. Which points lie on L(I), and how does L(I) change each time intensity I multiplies by 10?",
      choices: [
        "(0, 0), (10, 10), (100, 100); multiplying I by 10 multiplies L by 10",
        "(1, 0), (10, 10), (100, 20); multiplying I by 10 adds 10 dB to L",
        "(1, 10), (10, 20), (100, 30); multiplying I by 10 adds 1 dB to L",
      ],
      correct: 1,
    },
    show: {
      prompt:
        "Find the vertical asymptote, y-intercept, and x-intercept of the logarithmic curve k(x) = log_2(x + 8) - 2.",
      choices: [
        "VA x = 8, y-intercept (0, 1), x-intercept (4, 0)",
        "VA x = -8, y-intercept (0, 3), x-intercept (-7, 0)",
        "VA x = -8, y-intercept (0, 1), x-intercept (-4, 0)",
      ],
      correct: 2,
      rubric: {
        what: "sketching logarithmic graphs using vertical asymptotes, restricted domains, exact anchor points, intercepts, and end behavior",
        notYet:
          "Draws a horizontal asymptote instead of a vertical one, or evaluates a logarithm at zero or negative arguments.",
        partly:
          "Locates the vertical asymptote and domain correctly, yet forgets to account for vertical shifts when solving for the x-intercept.",
        yes: "Determines vertical asymptotes, domains, exact anchor points, intercepts, and asymptotic behavior of shifted logarithmic curves accurately.",
      },
    },
  },

  "ccss.math.hsf.if.c.8a": {
    materials:
      "three-form quadratic mats, completing-the-square algebra tiles, factoring templates, and graphing calculators",
    teach:
      "Every quadratic function can be rewritten in three equivalent forms, each exposing a different graph property at a glance. Standard form ax^2 + bx + c reveals the y-intercept c; factored form a(x - r_1)(x - r_2) reveals the zeros r_1, r_2 and symmetry axis x = (r_1 + r_2)/2; vertex form a(x - h)^2 + k (obtained by completing the square) reveals the maximum or minimum value k at x = h. Choose the rewrite that answers the specific contextual question directly.",
    guided: {
      prompt:
        "Complete the square on f(x) = x^2 - 8x + 11 to reveal its vertex form and minimum value.",
      choices: [
        "(x - 4)^2 + 11, minimum 11 at x = 4",
        "(x - 8)^2 - 53, minimum -53 at x = 8",
        "(x - 4)^2 - 5, minimum -5 at x = 4",
      ],
      correct: 2,
      hint: "Take half of -8 (which is -4), square it to get 16, and both add and subtract 16 so the overall value stays unchanged.",
    },
    practice: {
      prompt:
        "Factor P(x) = -2x^2 + 16x - 24 completely to show the break-even zeros and axis of symmetry.",
      choices: [
        "-2(x - 2)(x - 6), giving zeros x = 2 and x = 6 with symmetry x = 4",
        "-2(x + 2)(x + 6), giving zeros x = -2 and x = -6 with symmetry x = -4",
        "-2(x - 3)(x - 4), giving zeros x = 3 and x = 4 with symmetry x = 3.5",
      ],
      correct: 0,
    },
    sort: {
      prompt:
        "Match each equivalent form or property of f(x) = x^2 - 10x + 16 on the left to the feature it displays directly on the right.",
      pairs: [
        ["f(x) = x^2 - 10x + 16", "y-intercept at (0, 16)"],
        ["f(x) = (x - 2)(x - 8)", "x-intercepts at (2, 0) and (8, 0)"],
        ["f(x) = (x - 5)^2 - 9", "Minimum value -9 at vertex (5, -9)"],
        ["Midpoint of zeros 2 and 8", "Axis of symmetry x = 5"],
      ],
    },
    check: {
      prompt:
        "Complete the square on h(t) = -5t^2 + 30t + 15 to find the exact peak height and peak time of a water rocket.",
      choices: [
        "-5(t - 3)^2 + 24, peak 24 m at t = 3 s",
        "-5(t - 3)^2 + 60, peak 60 m at t = 3 s",
        "-5(t - 3)^2 - 30, peak 30 m at t = 3 s",
      ],
      correct: 1,
    },
    reteach:
      "When the leading coefficient a is not 1, factor a out of the first two terms BEFORE completing the square, and remember that any number added inside the parentheses is multiplied by a. In -5(t^2 - 6t) + 15, putting +9 inside the parentheses actually adds -5(9) = -45 to the expression, so you must balance it with +45 outside: -5(t - 3)^2 + 45 + 15 = -5(t - 3)^2 + 60.",
    transfer: {
      setting: "At a regional theater box office",
      prompt:
        "Concert profit in dollars at ticket price p is R(p) = -4p^2 + 200p - 1,600. Which equivalent form reveals the optimal ticket price directly, and what is the maximum profit?",
      choices: [
        "-4(p - 10)(p - 40), showing maximum profit $40 at p = $10",
        "-4(p - 25)^2 - 975, showing maximum profit $975 at p = $25",
        "-4(p - 25)^2 + 900, showing maximum profit $900 at p = $25",
      ],
      correct: 2,
    },
    show: {
      prompt:
        "Rewrite g(x) = 3x^2 + 12x - 15 in BOTH factored form and vertex form to read its zeros and minimum value directly.",
      choices: [
        "3(x + 5)(x - 1) and 3(x + 2)^2 - 27; zeros -5 and 1, minimum -27",
        "3(x - 5)(x + 1) and 3(x + 2)^2 - 19; zeros 5 and -1, minimum -19",
        "3(x + 5)(x - 1) and 3(x - 2)^2 - 27; zeros -5 and 1, minimum -27",
      ],
      correct: 0,
      rubric: {
        what: "factoring and completing the square on quadratics to expose zeros, symmetry, and extreme values",
        notYet:
          "Adds (b/2)^2 inside parentheses without subtracting the matching weighted amount outside, or leaves the leading coefficient unfactored.",
        partly:
          "Factors monic quadratics and completes the square when a = 1, yet drops the leading factor a when balancing non-monic vertex forms.",
        yes: "Rewrites monic and non-monic quadratics fluently into factored and vertex forms and interprets zeros, symmetry, and extrema accurately.",
      },
    },
  },

  "ccss.math.hsf.if.c.8b": {
    materials:
      "exponent-law rewrite strips, percent-rate conversion tables, scientific calculators, and dry-erase boards",
    teach:
      "Properties of exponents let you convert an exponential function to reveal its exact factor and percent rate of change over any desired time period. In f(t) = a · b^t, b > 1 means growth at rate (b - 1) × 100%, while 0 < b < 1 means decay at rate (1 - b) × 100%. Using b^(kt) = (b^k)^t and b^(t + c) = b^c · b^t converts between sub-periods and shifted starts—for example, 1.02^(12t) = (1.02^12)^t ≈ 1.268^t shows an effective 26.8% annual growth rate.",
    guided: {
      prompt:
        "Classify V(t) = 24,000(0.84)^t as exponential growth or decay and give the exact annual percent rate of change.",
      choices: [
        "Exponential decay of 16% per year",
        "Exponential decay of 84% per year",
        "Exponential growth of 84% per year",
      ],
      correct: 0,
      hint: "Compare the base 0.84 to 1: the percent change equals the distance between 1.00 and 0.84.",
    },
    practice: {
      prompt:
        "Use exponent laws to rewrite P(t) = 500(1.05)^(2t) in the form a · b^t, revealing the exact annual growth factor and annual percent rate.",
      choices: [
        "500(1.10)^t, representing 10% annual growth",
        "500(1.1025)^t, representing 10.25% annual growth",
        "1,000(1.05)^t, representing 5% annual growth",
      ],
      correct: 1,
    },
    sort: {
      prompt:
        "Match each exponential expression on the left to its equivalent per-unit-of-t percent change on the right.",
      pairs: [
        ["800(1.15)^t", "15% growth per unit of t"],
        ["800(0.72)^t", "28% decay per unit of t"],
        ["800(0.8)^(2t)", "36% decay per unit of t"],
        ["800(1.2)^(2t)", "44% growth per unit of t"],
      ],
    },
    check: {
      prompt:
        "A bacterial culture obeys B(t) = 300(2)^(t/3) after t hours. Given 2^(1/3) ≈ 1.260, what is the approximate hourly percent growth rate?",
      choices: [
        "66.7% growth per hour, from dividing 2 by 3",
        "126.0% growth per hour, from reading the base directly",
        "26.0% growth per hour, from (2^(1/3) - 1) × 100%",
      ],
      correct: 2,
    },
    reteach:
      "Always rewrite the exponent so ONLY the bare variable t sits outside the parentheses: b^(kt) = (b^k)^t. Once you evaluate the single number inside the parentheses, subtract 1 from it. If the result is +0.1025, that means +10.25% growth; if the result is -0.36, that means 36% decay. Never multiply the base by k or multiply the percent rate by k.",
    transfer: {
      setting: "In a credit-union savings review",
      prompt:
        "A certificate earns 1% interest each quarter under A(t) = 1,200(1.01)^(4t) after t years, with 1.01^4 ≈ 1.0406. What is the effective annual percent yield?",
      choices: [
        "About 4.06% per year, because (1.01)^4 ≈ 1.0406",
        "Exactly 4.00% per year, because 4 × 1% equals 4%",
        "About 1.04% per year, because 1% compounds four times",
      ],
      correct: 0,
    },
    show: {
      prompt:
        "Rewrite M(t) = 40(0.5)^(t - 2) in standard form a · b^t to reveal the exact initial value at t = 0 and the percent decrease per unit of t.",
      choices: [
        "10(0.5)^t, with initial value 10 and 50% decay per unit",
        "160(0.5)^t, with initial value 160 and 50% decay per unit",
        "160(0.25)^t, with initial value 160 and 75% decay per unit",
      ],
      correct: 1,
      rubric: {
        what: "applying exponent properties to rewrite exponential rules and read percent growth or decay rates",
        notYet:
          "Reads the decay factor itself (like 0.84) as an 84% loss, or multiplies the base by the exponent coefficient instead of raising to that power.",
        partly:
          "Interprets simple a · b^t bases accurately, yet makes algebraic errors when rewriting fractional or shifted exponents like t - 2.",
        yes: "Uses power and product laws of exponents accurately to convert exponential models and interpret effective percent rates and initial amounts.",
      },
    },
  },

  "ccss.math.hsf.if.c.9": {
    materials:
      "multi-representation comparison grids (equation, table, graph, description), calculators, and dry-erase boards",
    teach:
      "Comparing two functions displayed in different formats—such as an equation against a table or a verbal description against a graph—works best when you compute the same metric for both. Extract each function's y-intercept at x = 0, vertex or maximum value, slope, or average rate of change on a shared interval [a, b]. Placing both functions side by side in matching numerical terms turns cross-representation comparison into straightforward arithmetic.",
    guided: {
      prompt:
        "Function f is defined by f(x) = -2(x - 3)^2 + 14. Quadratic function g has table values g(0) = 6, g(1) = 13, g(2) = 16, g(3) = 13, and g(4) = 6. Which function has the greater maximum, and by how much?",
      choices: [
        "f has the greater maximum by 2 units",
        "g has the greater maximum by 2 units",
        "Both functions share the exact same maximum of 14",
      ],
      correct: 1,
      hint: "Read the vertex directly from f's vertex form, and spot the symmetry peak in g's table.",
    },
    practice: {
      prompt:
        "Compare linear function p(x) = 4x - 7 with linear function q, whose graph passes through (2, 5) and (6, 25). How do their slopes and y-intercepts compare?",
      choices: [
        "p has the greater slope, while q has the greater y-intercept",
        "q has the greater slope, while p has the greater y-intercept",
        "q has both the greater slope and the greater y-intercept",
      ],
      correct: 2,
    },
    sort: {
      prompt:
        "Compare f(x) = x^2 - 4x + 7 with quadratic table g: g(0) = 5, g(1) = 8, g(2) = 9, g(3) = 8, g(4) = 5. Match each property on the left to the accurate comparison on the right.",
      pairs: [
        ["y-intercept comparison", "f is higher (7 vs 5)"],
        ["Axis of symmetry", "Identical for both (x = 2)"],
        ["Average rate of change on [0, 2]", "g is greater (+2 vs -2)"],
        ["Vertex orientation", "f has a minimum; g has a maximum"],
      ],
    },
    check: {
      prompt:
        "Colony A follows A(t) = 120(1.5)^t. Colony B begins at 200 organisms and doubles every hour. Which colony has the larger average rate of change over 0 ≤ t ≤ 2?",
      choices: [
        "Colony B, at 300 versus 75 organisms per hour",
        "Colony A, at 150 versus 100 organisms per hour",
        "Colony B, at 600 versus 150 organisms per hour",
      ],
      correct: 0,
    },
    reteach:
      "Make a two-column comparison card with rows labeled 'y-intercept', 'Rate on [a, b]', and 'Vertex/Extremum'. Fill in Function 1 completely from its formula or words, then fill in Function 2 completely from its table or graph BEFORE looking at the answer choices. For q through (2, 5) and (6, 25), slope is (25 - 5)/(6 - 2) = 5 and y = 5x - 5, making the side-by-side check with p(x) = 4x - 7 unmistakable.",
    transfer: {
      setting: "In a municipal water billing audit",
      prompt:
        "Plan X charges $25 plus $3 per thousand gallons. Plan Y's table lists $15 for 0, $31 for 4, and $47 for 8 thousand gallons. At what usage do both plans cost the same, and which has the lower unit rate?",
      choices: [
        "Equal at 5 thousand gallons; Plan Y has the lower unit rate",
        "Equal at 10 thousand gallons; Plan X has the lower unit rate",
        "Equal at 10 thousand gallons; Plan Y has the lower unit rate",
      ],
      correct: 1,
    },
    show: {
      prompt:
        "Compare u(x) = 3x^2 - 12x + 10 with upward-opening parabola v(x), whose graph has x-intercepts (-1, 0) and (5, 0) and vertex (2, -9). Which has the lower minimum, and which has the higher y-intercept?",
      choices: [
        "u has the lower minimum (-2 vs -9), and v has the higher y-intercept",
        "v has the lower minimum (-9 vs -2), and both share y-intercept 10",
        "v has the lower minimum (-9 vs -2), and u has the higher y-intercept (10 vs -5)",
      ],
      correct: 2,
      rubric: {
        what: "comparing slopes, intercepts, extrema, and average rates of change across equations, tables, graphs, and verbal models",
        notYet:
          "Compares raw table numbers without aligning equal intervals or computing the leading coefficient of a graphed function.",
        partly:
          "Extracts features from equations and tables accurately, yet forgets to divide by interval length when comparing average rates or misreads signed intercepts.",
        yes: "Translates diverse function representations into matched quantitative features and justifies comparisons accurately.",
      },
    },
  },

  // =========================================================================
  // LINEAR, QUADRATIC, AND EXPONENTIAL MODELS (HSF-LE — 5 skills)
  // =========================================================================

  "ccss.math.hsf.le.a.1a": {
    materials:
      "first-difference and successive-ratio tables, algebraic proof strips, calculators, and dry-erase boards",
    teach:
      "Algebra proves why equal input intervals of width h behave identically everywhere on linear and exponential graphs. For any linear function L(x) = mx + b, the output difference L(x + h) - L(x) = [m(x + h) + b] - [mx + b] = mh depends solely on h, never on x. For any exponential function E(x) = a · r^x (with a ≠ 0), the output ratio E(x + h) / E(x) = (a · r^(x + h)) / (a · r^x) = r^h also depends solely on h, proving constant factors over equal intervals.",
    guided: {
      prompt:
        "For the linear function L(x) = 7x - 4, simplify L(x + h) - L(x) to prove how much the output changes over any interval of width h.",
      choices: ["7h - 8", "7x + 7h", "7h"],
      correct: 2,
      hint: "Expand 7(x + h) - 4 and subtract (7x - 4), making sure both 7x and -4 cancel.",
    },
    practice: {
      prompt:
        "For E(x) = 5 · 3^x, simplify the ratio E(x + 2) / E(x) to prove the constant growth factor over every 2-unit interval.",
      choices: [
        "9, which is independent of x",
        "6, from multiplying base 3 by width 2",
        "45, by keeping the starting coefficient 5",
      ],
      correct: 0,
    },
    sort: {
      prompt:
        "Each output list corresponds to equally spaced inputs x = 0, 2, 4, 6. Match each list on the left to the constant-change proof it satisfies on the right.",
      pairs: [
        ["Outputs: 10, 17, 24, 31", "Linear (equal difference +7 per step)"],
        ["Outputs: 8, 12, 18, 27", "Exponential (equal factor 1.5 per step)"],
        ["Outputs: 50, 38, 26, 14", "Linear (equal difference -12 per step)"],
        ["Outputs: 1, 4, 16, 64", "Exponential (equal factor 4 per step)"],
      ],
    },
    check: {
      prompt:
        "A student claims Q(x) = x^2 grows by equal differences over equal intervals because Q(2) - Q(1) = 3. Which single counterexample disproves that claim?",
      choices: [
        "Q(0) = 0, which prevents any constant difference",
        "On the next equal interval [2, 3], Q(3) - Q(2) = 5, not 3",
        "Q(4) = 16 is an even integer rather than an odd integer",
      ],
      correct: 1,
    },
    reteach:
      "Always verify that the x-values step by EQUAL widths before testing differences or ratios. Then run two quick tests across consecutive rows: subtract (y_next - y_prev) to check for a constant difference (linear), and divide (y_next / y_prev) to check for a constant ratio (exponential). In the proof for E(x) = a · r^x, notice that BOTH a and r^x cancel cleanly from numerator and denominator, leaving only r^h.",
    transfer: {
      setting: "In a forestry biomass audit",
      prompt:
        "Timber volume in a managed plot is measured every 5 years: Year 0 has 120 m^3, Year 5 has 180 m^3, Year 10 has 270 m^3, and Year 15 has 405 m^3. Which model fits, and what invariant proves it?",
      choices: [
        "Linear, because the first step increases by exactly 60 m^3",
        "Linear, because every measurement interval spans exactly 5 years",
        "Exponential, because every 5-year output ratio equals 1.5",
      ],
      correct: 2,
    },
    show: {
      prompt:
        "Prove algebraically why f(x) = a · b^x (a ≠ 0, b > 0) changes by a constant factor over any interval of width k, and compute that factor for f(x) = 12(0.5)^x when k = 3.",
      choices: [
        "f(x + k) / f(x) = b^k, giving a constant factor of 1/8 for k = 3",
        "f(x + k) - f(x) = kb, giving a constant difference of 1.5 for k = 3",
        "f(x + k) / f(x) = a · b^k, giving a constant factor of 1.5 for k = 3",
      ],
      correct: 0,
      rubric: {
        what: "proving constant differences for linear functions and constant ratios for exponential functions over equal intervals",
        notYet:
          "Tests only a single interval, omits checking equal input spacing, or retains x in the simplified difference or ratio.",
        partly:
          "Identifies constant differences and ratios in numerical tables cleanly, yet makes exponent-cancellation errors in the general algebraic proof.",
        yes: "Establishes L(x + h) - L(x) = mh and E(x + h)/E(x) = r^h algebraically and applies both tests to classify data tables.",
      },
    },
  },

  "ccss.math.hsf.le.a.2": {
    materials:
      "two-point linear and exponential model builders, root-extraction charts, scientific calculators, and coordinate grids",
    teach:
      "Any two distinct input-output pairs (x_1, y_1) and (x_2, y_2) determine a unique linear function—and, when both outputs are positive, a unique exponential function. For a linear model f(x) = mx + b, compute slope m = (y_2 - y_1)/(x_2 - x_1) and solve for b. For an exponential model g(x) = a · b^x, divide outputs to get b^(x_2 - x_1) = y_2 / y_1, extract the root for b, and solve a = y_1 / b^(x_1). Always check both starting points in your final formula.",
    guided: {
      prompt:
        "Construct the linear function f(x) = mx + b whose graph passes through (3, 11) and (7, 27).",
      choices: [
        "f(x) = 4x - 1",
        "f(x) = 4x + 11",
        "f(x) = 0.25x + 10.25",
      ],
      correct: 0,
      hint: "Find slope m = (27 - 11)/(7 - 3) = 4, then substitute (3, 11) into y = 4x + b to solve for b.",
    },
    practice: {
      prompt:
        "Build the exponential function g(x) = a · b^x (with b > 0) passing through (1, 12) and (3, 108).",
      choices: [
        "g(x) = 12(3)^x",
        "g(x) = 4(3)^x",
        "g(x) = 4(9)^x",
      ],
      correct: 1,
    },
    sort: {
      prompt:
        "Match each model type and pair of points on the left to the constructed function on the right.",
      pairs: [
        ["Linear through (0, 5) and (4, -7)", "f(x) = -3x + 5"],
        ["Exponential through (0, 6) and (2, 24)", "g(x) = 6(2)^x"],
        ["Linear through (2, 9) and (5, 18)", "f(x) = 3x + 3"],
        ["Exponential through (1, 20) and (2, 10)", "g(x) = 40(0.5)^x"],
      ],
    },
    check: {
      prompt:
        "A geometric sequence has second term a_2 = 18 and fifth term a_5 = 486. Construct its explicit rule a_n = a_1 · r^(n - 1).",
      choices: [
        "a_n = 18(3)^(n - 1)",
        "a_n = 6(27)^(n - 1)",
        "a_n = 6(3)^(n - 1)",
      ],
      correct: 2,
    },
    reteach:
      "When neither given point has x = 0, do not plug y_1 in as the initial value a or y-intercept b! For the exponential points (1, 12) and (3, 108), notice the x-gap is 3 - 1 = 2 steps, so b^2 = 108 / 12 = 9, making the single-step base b = 3. Stepping back one unit from x = 1 to x = 0 divides 12 by 3 to reveal a = 4, giving g(x) = 4(3)^x.",
    transfer: {
      setting: "In a pharmacology lab",
      prompt:
        "Bloodstream antibiotic concentration decays exponentially, measuring 80 mg/L at t = 2 hours and 20 mg/L at t = 4 hours. Write C(t) = a · b^t and state the initial dose C(0).",
      choices: [
        "C(t) = 320(0.5)^t, with initial dose 320 mg/L",
        "C(t) = 160(0.5)^t, with initial dose 160 mg/L",
        "C(t) = 320(0.25)^t, with initial dose 320 mg/L",
      ],
      correct: 0,
    },
    show: {
      prompt:
        "A table gives f(2) = 15 and f(5) = 120. Construct BOTH a linear rule L(x) and an exponential rule E(x) that pass through both points.",
      choices: [
        "L(x) = 35x + 15 and E(x) = 15(2)^x",
        "L(x) = 35x - 55 and E(x) = 3.75(2)^x",
        "L(x) = 35x - 55 and E(x) = 7.5(2)^x",
      ],
      correct: 1,
      rubric: {
        what: "constructing linear and exponential functions and sequences from two points, tables, or descriptions",
        notYet:
          "Uses a non-zero point's y-value as the y-intercept or treats the multi-step ratio y_2/y_1 as the single-step base.",
        partly:
          "Finds slopes and bases cleanly when (0, y_0) is given, yet makes arithmetic slips solving back for b or a when x_1 ≠ 0.",
        yes: "Constructs exact linear and exponential models from any two input-output pairs and verifies both points in the finished rules.",
      },
    },
  },

  "ccss.math.hsf.le.a.3": {
    materials:
      "multi-family growth comparison tables, graphing calculators with adjustable windows, and dry-erase boards",
    teach:
      "Even when a linear, quadratic, or higher-degree polynomial begins far ahead, any exponential growth rule a · b^x (with a > 0 and b > 1) will eventually overtake it and remain strictly larger forever. Polynomials expand by bounded degree differences, whereas exponential functions multiply their entire accumulated height by b on every unit step. For example, p(x) = x^2 + 50 leads e(x) = 2^x through x = 6 (86 vs. 64), yet at x = 7, 2^7 = 128 passes 99 and pulls steadily away.",
    guided: {
      prompt:
        "Compare f(x) = 10x + 20 and g(x) = 2^x for positive integers. What is the smallest integer x ≥ 1 where g(x) > f(x)?",
      choices: ["x = 6", "x = 7", "x = 8"],
      correct: 1,
      hint: "Compute both functions at x = 6 and x = 7: compare 80 vs. 64 first, then check 90 vs. 128.",
    },
    practice: {
      prompt:
        "Compare quadratic q(x) = 5x^2 and exponential h(x) = 2^x for integers x ≥ 1. At which integer x does h(x) permanently overtake q(x)?",
      choices: ["x = 7", "x = 8", "x = 9"],
      correct: 2,
    },
    sort: {
      prompt:
        "Match each pair of competing growth models on the left to the correct long-run dominance conclusion as x → +∞ on the right.",
      pairs: [
        ["E(x) = 0.01(1.5)^x vs P(x) = 1,000x^3", "E(x) eventually exceeds P(x)"],
        ["Q(x) = 2x^2 vs L(x) = 500x + 9,000", "Q(x) eventually exceeds L(x)"],
        ["F(x) = 3^x vs G(x) = x^4 + 200", "F(x) eventually exceeds G(x)"],
        ["A(x) = 100(1.02)^x vs B(x) = 500x", "A(x) eventually exceeds B(x)"],
      ],
    },
    check: {
      prompt:
        "Why does h(x) = 0.5(1.1)^x eventually surpass p(x) = 100x^2 even though p(10) = 10,000 dwarfs h(10) ≈ 1.30?",
      choices: [
        "Each unit step multiplies h(x) by 1.1, so its step gains eventually outgrow any polynomial's gains",
        "Because the growth factor 1.1 is larger than the starting multiplier 0.5",
        "Because quadratic curves always peak and bend downward for sufficiently large x",
      ],
      correct: 0,
    },
    reteach:
      "Zooming in on x = 0 to x = 5 often hides the true crossover because a large coefficient or head start makes a polynomial look unbeatable at first. Extend your comparison table or widen your graphing window until the exponential's step-to-step jump surpasses the polynomial's jump—for 5x^2 vs. 2^x, at x = 8 we have 320 vs. 256, and just one step later at x = 9 we jump to 405 vs. 512.",
    transfer: {
      setting: "In a computer-science runtime audit",
      prompt:
        "Algorithm A takes A(n) = 20n^2 operations and Algorithm B takes B(n) = 3^n operations for input size n ≥ 1. At what smallest integer n does B(n) exceed A(n), and what happens afterward?",
      choices: [
        "At n = 5, and A(n) later catches back up near n = 10",
        "At n = 6, and B(n) stays far larger than A(n) for every n ≥ 6",
        "At n = 7, and both curves stay nearly parallel afterward",
      ],
      correct: 1,
    },
    show: {
      prompt:
        "Evaluate L(x) = 100x, Q(x) = 4x^2, and E(x) = 3^x at x = 4, 5, and 6 to find the first integer where E(x) exceeds BOTH L(x) and Q(x).",
      choices: [
        "At x = 4, where E(4) = 81 exceeds both L(4) and Q(4)",
        "At x = 5, where E(5) = 243 exceeds both L(5) and Q(5)",
        "At x = 6, where E(6) = 729 exceeds both L(6) = 600 and Q(6) = 144",
      ],
      correct: 2,
      rubric: {
        what: "using tables and graphs to determine crossover inputs where exponential growth overtakes linear and polynomial growth",
        notYet:
          "Judges long-term dominance solely from small inputs near x = 0 or concludes a large leading coefficient keeps a polynomial ahead forever.",
        partly:
          "Recognizes that exponential growth overtakes polynomials eventually, yet miscalculates the exact integer crossover value.",
        yes: "Computes exact crossover points across linear, quadratic, and exponential models and justifies long-run exponential dominance clearly.",
      },
    },
  },

  "ccss.math.hsf.le.a.4": {
    materials:
      "exponential-isolation flowcharts, base-2/10/e logarithm reference strips, scientific calculators, and dry-erase boards",
    teach:
      "Solving an exponential target equation a · b^(ct) = d follows three exact steps. First, divide both sides by coefficient a to isolate the power: b^(ct) = d / a. Second, apply the matching base logarithm (log_2, log_10, or ln for base e) to bring down the exponent: ct = log_b(d / a). Third, divide by c to get t = log_b(d / a) / c, then evaluate with a calculator (using ln(u) / ln(2) for base-2 logs when needed).",
    guided: {
      prompt:
        "Isolate the base-10 power and express the exact solution of 5 · 10^(2t) = 350 as a logarithm.",
      choices: [
        "t = log_10(350) / 10",
        "t = 2 log_10(70)",
        "t = log_10(70) / 2",
      ],
      correct: 2,
      hint: "Divide 350 by 5 first to get 10^(2t) = 70, take log_10 of both sides, and finally divide by 2.",
    },
    practice: {
      prompt:
        "Solve 40 · e^(0.2t) = 200 exactly with natural logarithms, and approximate t to two decimal places using ln(5) ≈ 1.6094.",
      choices: [
        "t = ln(5) / 0.2 ≈ 8.05",
        "t = 0.2 ln(5) ≈ 0.32",
        "t = ln(160) / 0.2 ≈ 25.38",
      ],
      correct: 0,
    },
    sort: {
      prompt:
        "Match each exponential model equation on the left to its exact logarithmic solution for t on the right.",
      pairs: [
        ["3 · 2^t = 48", "t = log_2(16) = 4"],
        ["100 · e^(0.5t) = 700", "t = 2 ln(7)"],
        ["2 · 10^(3t) = 50", "t = log_10(25) / 3"],
        ["8 · 2^(4t) = 56", "t = log_2(7) / 4"],
      ],
    },
    check: {
      prompt:
        "A radioactive isotope decays via M(t) = 120 · 2^(-t/6) milligrams over t days. Which logarithmic expression gives the exact time when M(t) = 15 mg, and what is its value?",
      choices: [
        "t = 6 log_2(1/8) = -18 days",
        "t = -6 log_2(1/8) = 18 days",
        "t = -log_2(1/8) / 6 = 0.5 days",
      ],
      correct: 1,
    },
    reteach:
      "Never merge coefficient a with base b—for 5 · 10^(2t) = 350, 5 · 10^(2t) is NOT 50^(2t) because exponents bind tightly to 10 before multiplication. Divide by 5 as your very first move, leaving 10^(2t) = 70. When checking your rounded decimal answer, substitute it back into the original left-hand side on your calculator to confirm it lands right on the target d.",
    transfer: {
      setting: "In a municipal finance office",
      prompt:
        "A reserve fund grows continuously under A(t) = 25,000e^(0.04t) dollars after t years. Using ln(2) ≈ 0.6931, express and approximate the doubling time to reach $50,000.",
      choices: [
        "t = 0.04 ln(2) ≈ 0.03 years",
        "t = ln(50,000) / 0.04 ≈ 270.49 years",
        "t = ln(2) / 0.04 ≈ 17.33 years",
      ],
      correct: 2,
    },
    show: {
      prompt:
        "Solve 15 · 2^(0.5t) = 150 in exact logarithmic form and round t to the nearest tenth using log_2(10) = ln(10)/ln(2) ≈ 3.3219.",
      choices: [
        "t = 2 log_2(10) ≈ 6.6",
        "t = log_2(10) / 2 ≈ 1.7",
        "t = 2 log_2(135) ≈ 14.2",
      ],
      correct: 0,
      rubric: {
        what: "solving ab^(ct) = d as exact logarithms in bases 2, 10, and e and evaluating approximations accurately",
        notYet:
          "Subtracts a from d instead of dividing by a, multiplies a into base b, or omits dividing by exponent coefficient c.",
        partly:
          "Isolates the exponential factor and writes the logarithm cleanly, yet multiplies instead of dividing by c or drops a negative sign on decay exponents.",
        yes: "Isolates exponential terms cleanly, expresses exact solutions with log_2, log_10, or ln, and computes accurate decimal approximations.",
      },
    },
  },

  "ccss.math.hsf.le.b.5": {
    materials:
      "parameter-annotation cards, unit-tracking sentence strips, modeling tables, and dry-erase boards",
    teach:
      "Every constant inside a linear or exponential formula describes a real measurement with concrete units. In a linear model f(t) = mt + b, b is the starting quantity at t = 0 and m is the constant amount added or removed per single unit of t. In an exponential model g(t) = a · r^t, a is the initial quantity at t = 0 and r is the per-unit multiplier—meaning r = 1.07 signals a 7% increase per unit, while r = 0.92 signals an 8% decrease per unit.",
    guided: {
      prompt:
        "A diver's air-tank pressure in psi after m minutes underwater obeys P(m) = 3,000 - 45m. What do 3,000 and -45 represent?",
      choices: [
        "Starting pressure is 3,000 psi, decreasing by 45 psi each minute",
        "Starting pressure is 45 psi, decreasing by 3,000 psi each minute",
        "Air lasts 3,000 minutes and loses 45% of its pressure each minute",
      ],
      correct: 0,
      hint: "Evaluate P(0) to identify the starting pressure, and check how P(m) changes when m increases by 1 minute.",
    },
    practice: {
      prompt:
        "A delivery van's resale value t years after purchase is V(t) = 34,000(0.87)^t dollars. Interpret both 34,000 and 0.87 in context.",
      choices: [
        "Starts at $34,000 and loses 87% of its value each year",
        "Starts at $34,000 and retains 87% (loses 13%) of its value each year",
        "Starts at $34,000 and declines by a flat $870 every year",
      ],
      correct: 1,
    },
    sort: {
      prompt:
        "Given C(t) = 650(1.08)^t (subscribers after t months) and L(x) = 120 + 18x (dollars for x studio hours), match each parameter on the left to its exact meaning on the right.",
      pairs: [
        ["650 in C(t)", "Initial total of 650 subscribers at month 0"],
        ["1.08 in C(t)", "Monthly growth of 8% over the prior month"],
        ["120 in L(x)", "Fixed booking fee of $120 before any hours"],
        ["18 in L(x)", "Hourly studio rental charge of $18 per hour"],
      ],
    },
    check: {
      prompt:
        "An invasive reed covers A(w) = 42(1.25)^w square meters after w weeks. Which interpretation accurately explains 42 and 1.25?",
      choices: [
        "Starts at 1.25 m^2 and adds 42 m^2 each week",
        "Starts at 42 m^2 and grows by 125% each week",
        "Starts at 42 m^2 and grows by 25% each week",
      ],
      correct: 2,
    },
    reteach:
      "Plug in t = 0 and t = 1 to expose every parameter's exact role with zero guessing. For V(t) = 34,000(0.87)^t, t = 0 gives $34,000 (the purchase value), and t = 1 gives $34,000 × 0.87 = $29,580. Because 87% remains after one year, the van lost 100% - 87% = 13%, never 87%.",
    transfer: {
      setting: "In a solar installation proposal",
      prompt:
        "Net household savings in dollars m months after buying panels follow S(m) = -9,600 + 160m. Interpret -9,600 and +160, and determine when S(m) = 0.",
      choices: [
        "$9,600 initial cost and $160 saved monthly, breaking even at 60 months",
        "$160 initial fee and $9,600 saved monthly, breaking even at 60 months",
        "$9,600 initial cost and 160% monthly return, breaking even at 16 months",
      ],
      correct: 0,
    },
    show: {
      prompt:
        "A mug of coffee cools according to T(t) = 22 + 68(0.91)^t degrees Celsius after t minutes. Interpret 22, 68, and 0.91 in this physical context.",
      choices: [
        "Starts at 68°C, loses 91% of its temperature per minute, stops at 22°C",
        "Room temperature is 22°C, starts 68°C above room temp (90°C), excess drops 9% per minute",
        "Starts at 22°C, gains 68°C per minute, and keeps 91% of its heat indefinitely",
      ],
      correct: 1,
      rubric: {
        what: "interpreting linear slopes, intercepts, exponential initial values, factors, and shifts with precise contextual units",
        notYet:
          "Confuses growth/decay factors with flat additive changes, or misreads r = 0.87 as an 87% drop and r = 1.25 as a 125% gain.",
        partly:
          "Explains standard linear and unshifted exponential parameters accurately, yet misinterprets shifted asymptotes like ambient temperature +22.",
        yes: "Connects every coefficient, base, and constant shift in linear and exponential models to accurate real-world quantities and units.",
      },
    },
  },

  // =========================================================================
  // TRIGONOMETRIC FUNCTIONS (HSF-TF — 9 skills)
  // =========================================================================

  "ccss.math.hsf.tf.a.1": {
    materials:
      "unit-circle radian protractors, flexible arc-length measuring strings, conversion strips, and scientific calculators",
    teach:
      "One radian is the central angle that subtends an arc equal in length to the circle's radius. On a unit circle (r = 1), an angle of θ radians intercepts an arc of exact length θ; because the unit circumference is 2π, a full 360° turn equals 2π radians and 180° equals π radians. Scaling to any radius r gives the arc-length rule s = rθ (with θ strictly in radians), while multiplying by π/180° or 180°/π converts cleanly between degrees and radians.",
    guided: {
      prompt:
        "Convert the angle measure 135° into exact simplified radian measure.",
      choices: ["2π/3 radians", "3π/4 radians", "5π/6 radians"],
      correct: 1,
      hint: "Multiply 135° by π / 180° and divide both numerator and denominator by 45.",
    },
    practice: {
      prompt:
        "A central angle measuring 1.8 radians subtends an arc on a circle of radius 15 cm. What is the exact arc length s?",
      choices: ["8.33 cm", "16.8 cm", "27 cm"],
      correct: 2,
    },
    sort: {
      prompt:
        "Match each degree measure or arc-length description on the left to its exact radian measure on the right.",
      pairs: [
        ["30°", "π/6 radians"],
        ["240°", "4π/3 radians"],
        ["Arc length 5/2 on a unit circle (r = 1)", "5/2 radians"],
        ["Arc length 12 on a circle of radius 4", "3 radians"],
      ],
    },
    check: {
      prompt:
        "Convert the radian angle 7π/6 into exact degree measure.",
      choices: ["210°", "150°", "300°"],
      correct: 0,
    },
    reteach:
      "Anchor every radian conversion to the single landmark π = 180°. From that benchmark, π/2 = 90°, π/3 = 60°, π/4 = 45°, and π/6 = 30° fall out by simple division. Then 135° is just three 45° wedges (3π/4), and 7π/6 is seven 30° wedges (210°). Remember to convert degrees to radians BEFORE multiplying by radius r in s = rθ.",
    transfer: {
      setting: "In a CNC robotics workshop",
      prompt:
        "A robotic arm of length 0.8 meters sweeps its tip along a circular arc of 1.2 meters. What central angle in radians did the arm rotate?",
      choices: ["0.96 radians", "1.5 radians", "0.67 radians"],
      correct: 1,
    },
    show: {
      prompt:
        "On a circle of radius 12 inches, a central angle measures 150°. Express the angle in exact radians and compute the exact subtended arc length.",
      choices: [
        "5π/6 radians and 5π inches",
        "2π/3 radians and 8π inches",
        "5π/6 radians and 10π inches",
      ],
      correct: 2,
      rubric: {
        what: "interpreting radian measure as unit-circle arc length, converting between degrees and radians, and applying s = rθ",
        notYet:
          "Substitutes degree values directly into s = rθ, or inverts the conversion ratio π/180° when changing units.",
        partly:
          "Converts benchmark angles cleanly between degrees and radians, yet multiplies r and s instead of dividing s/r when solving for θ.",
        yes: "Links radian measure directly to subtended arc length, converts accurately in both directions, and solves s = rθ cleanly.",
      },
    },
  },

  "ccss.math.hsf.tf.a.2": {
    materials:
      "laminated unit-circle coordinate plates, rotating radius pointers, quadrant sign charts, and dry-erase boards",
    teach:
      "Right triangles handle only acute angles between 0 and π/2, but the unit circle x^2 + y^2 = 1 extends sine, cosine, and tangent to all real numbers. Starting at (1, 0), wrap any real radian measure θ counterclockwise if θ > 0 (or clockwise if θ < 0) to reach terminal point (x, y). By definition, cos(θ) = x, sin(θ) = y, and tan(θ) = y / x whenever x ≠ 0. Because you may wind around the circle any number of revolutions in either direction, every real number defines a unique coordinate point.",
    guided: {
      prompt:
        "A real angle θ terminates at the unit-circle point (-5/13, 12/13) in Quadrant II. State cos(θ) and sin(θ).",
      choices: [
        "cos(θ) = 12/13 and sin(θ) = -5/13",
        "cos(θ) = 5/13 and sin(θ) = 12/13",
        "cos(θ) = -5/13 and sin(θ) = 12/13",
      ],
      correct: 2,
      hint: "Keep alphabetical order: (x, y) on the unit circle matches (cos θ, sin θ).",
    },
    practice: {
      prompt:
        "Rotating counterclockwise by θ = 3π/2 radians from (1, 0) reaches (0, -1). What are cos(3π/2), sin(3π/2), and tan(3π/2)?",
      choices: [
        "cos = 0, sin = -1, and tan is undefined",
        "cos = -1, sin = 0, and tan = 0",
        "cos = 0, sin = 1, and tan = 0",
      ],
      correct: 0,
    },
    sort: {
      prompt:
        "Match each radian turn on the left to its exact unit-circle terminal point (cos θ, sin θ) on the right.",
      pairs: [
        ["θ = π", "(-1, 0)"],
        ["θ = -π/2", "(0, -1)"],
        ["θ = 5π/2", "(0, 1)"],
        ["θ = 2π", "(1, 0)"],
      ],
    },
    check: {
      prompt:
        "If an angle θ terminates in Quadrant III on the unit circle, what are the signs of cos(θ), sin(θ), and tan(θ)?",
      choices: [
        "cos > 0, sin < 0, tan < 0",
        "cos < 0, sin < 0, tan > 0",
        "cos < 0, sin > 0, tan < 0",
      ],
      correct: 1,
    },
    reteach:
      "Walk around the four compass points of the unit circle in quarter-turns of π/2: 0 is East at (1, 0), π/2 is North at (0, 1), π is West at (-1, 0), and 3π/2 is South at (0, -1). Positive angles march counterclockwise; negative angles march clockwise; angles larger than 2π simply keep looping around the circle—so 3π makes one full loop (2π) plus a half-turn (π) to land West at (-1, 0).",
    transfer: {
      setting: "In a wind-turbine monitoring system",
      prompt:
        "A blade tip begins at (1, 0) on a normalized unit-circle display and turns counterclockwise through θ = 3π radians. Where does the tip finish, and what is cos(3π)?",
      choices: [
        "At (1, 0), giving cos(3π) = 1",
        "At (0, -1), giving cos(3π) = 0",
        "At (-1, 0), giving cos(3π) = -1",
      ],
      correct: 2,
    },
    show: {
      prompt:
        "An angle θ winds clockwise from (1, 0) to the unit-circle point (3/5, -4/5) in Quadrant IV. State cos(θ), sin(θ), and tan(θ), and justify that the point lies on the unit circle.",
      choices: [
        "cos(θ) = 3/5, sin(θ) = -4/5, tan(θ) = -4/3, since (3/5)^2 + (-4/5)^2 = 1",
        "cos(θ) = -4/5, sin(θ) = 3/5, tan(θ) = -3/4, since 3/5 + 4/5 > 1",
        "cos(θ) = 3/5, sin(θ) = 4/5, tan(θ) = 4/3, since lengths stay positive",
      ],
      correct: 0,
      rubric: {
        what: "using unit-circle wrapping to define cosine, sine, and tangent for arbitrary positive, negative, and multi-turn real numbers",
        notYet:
          "Swaps x and y when reading cosine and sine, treats all trig ratios as positive across quadrants, or says tan(3π/2) equals 0.",
        partly:
          "Reads Quadrant I and quadrantal points accurately, yet slips on negative clockwise turns or multi-revolution angles like 5π/2.",
        yes: "Determines terminal coordinates, signs, and exact sine, cosine, and tangent values across all quadrants and real-number turns.",
      },
    },
  },

  "ccss.math.hsf.tf.a.3": {
    materials:
      "30-60-90 and 45-45-90 triangle cutouts, unit-circle reflection overlays, exact-radical cards, and dry-erase boards",
    teach:
      "Two special right triangles fit inside the unit circle to yield exact trigonometric values: the 45°-45°-90° triangle gives (√2/2, √2/2) at π/4, while half an equilateral triangle gives (√3/2, 1/2) at π/6 and (1/2, √3/2) at π/3. Reflecting a Quadrant I point (c, s) across the axes gives every counterpart around the circle: π - x in Quadrant II has (-c, s), π + x in Quadrant III has (-c, -s), and 2π - x in Quadrant IV has (c, -s).",
    guided: {
      prompt:
        "Use the π/6 reference triangle and Quadrant II symmetry (π - π/6 = 5π/6) to find exact values of cos(5π/6) and sin(5π/6).",
      choices: [
        "cos(5π/6) = -√3/2 and sin(5π/6) = 1/2",
        "cos(5π/6) = -1/2 and sin(5π/6) = √3/2",
        "cos(5π/6) = √3/2 and sin(5π/6) = -1/2",
      ],
      correct: 0,
      hint: "Start with (√3/2, 1/2) at π/6, then reflect into Quadrant II by negating only the x-coordinate.",
    },
    practice: {
      prompt:
        "Use the special π/4 triangle and Quadrant III reflection (π + π/4) to evaluate tan(5π/4) exactly.",
      choices: ["tan(5π/4) = -1", "tan(5π/4) = 1", "tan(5π/4) = √3"],
      correct: 1,
    },
    sort: {
      prompt:
        "Match each exact special-angle trigonometric expression on the left to its exact simplified value on the right.",
      pairs: [
        ["sin(π/3)", "√3 / 2"],
        ["cos(2π/3)", "-1/2"],
        ["tan(π/6)", "√3 / 3"],
        ["sin(7π/4)", "-√2 / 2"],
      ],
    },
    check: {
      prompt:
        "Suppose an acute angle x satisfies cos(x) = 0.6 and sin(x) = 0.8. Using unit-circle reflections, what are cos(π + x) and sin(2π - x)?",
      choices: [
        "cos(π + x) = 0.6 and sin(2π - x) = 0.8",
        "cos(π + x) = -0.8 and sin(2π - x) = -0.6",
        "cos(π + x) = -0.6 and sin(2π - x) = -0.8",
      ],
      correct: 2,
    },
    reteach:
      "Always execute a quick two-step routine for any special angle: Step 1, read the denominator to grab the reference coordinates from Quadrant I (denominator 6 means wide-and-short (√3/2, 1/2); denominator 4 means balanced (√2/2, √2/2); denominator 3 means narrow-and-tall (1/2, √3/2)). Step 2, locate the quadrant to attach + or - signs to x and y.",
    transfer: {
      setting: "In a surveying optics station",
      prompt:
        "A laser dial of radius 10 meters aims at angle θ = 4π/3 radians (π + π/3). What are the exact target coordinates (10 cos θ, 10 sin θ)?",
      choices: [
        "(-5, -5√3) meters",
        "(-5√3, -5) meters",
        "(5, -5√3) meters",
      ],
      correct: 0,
    },
    show: {
      prompt:
        "Use special triangles and unit-circle symmetry to compute both cos(11π/6) + sin(4π/3) and tan(2π/3) exactly.",
      choices: [
        "Sum equals √3, and tan(2π/3) = √3",
        "Sum equals 0, and tan(2π/3) = -√3",
        "Sum equals -1, and tan(2π/3) = -√3/3",
      ],
      correct: 1,
      rubric: {
        what: "deriving exact trigonometric values for special angles and quadrant reflections π - x, π + x, and 2π - x",
        notYet:
          "Swaps sine and cosine between π/6 and π/3, or leaves out negative quadrant signs when reflecting out of Quadrant I.",
        partly:
          "Evaluates Quadrant I special ratios accurately, yet misapplies signs on Quadrant III/IV reflections or leaves tangent ratios unsimplified.",
        yes: "Uses special right triangles and unit-circle reflections fluently to produce exact sine, cosine, and tangent values around the circle.",
      },
    },
  },

  "ccss.math.hsf.tf.a.4": {
    materials:
      "unit-circle folding transparencies, periodic wave strips, even-odd symmetry charts, and graphing calculators",
    teach:
      "Unit-circle geometry directly proves the symmetry and periodicity of trigonometric functions. Turning clockwise by -θ reflects (cos θ, sin θ) across the x-axis to (cos θ, -sin θ), proving cosine is EVEN (cos(-θ) = cos θ) while sine and tangent are ODD (sin(-θ) = -sin θ and tan(-θ) = -tan θ). Adding one full revolution 2π returns to the identical point, giving sine and cosine period 2π; adding a half-turn π moves (x, y) to (-x, -y), preserving y/x and giving tangent period π.",
    guided: {
      prompt:
        "Given cos(α) = 0.28 and sin(α) = 0.96, apply even and odd unit-circle symmetry to determine cos(-α) and sin(-α).",
      choices: [
        "cos(-α) = -0.28 and sin(-α) = 0.96",
        "cos(-α) = 0.28 and sin(-α) = -0.96",
        "cos(-α) = -0.28 and sin(-α) = -0.96",
      ],
      correct: 1,
      hint: "Reflecting across the x-axis keeps the x-coordinate (cosine) identical while negating the y-coordinate (sine).",
    },
    practice: {
      prompt:
        "Why does tan(θ) have fundamental period π instead of 2π?",
      choices: [
        "Because tangent is undefined at both π and 2π",
        "Because rotating by π leaves both x and y unchanged on the circle",
        "Because rotating by π maps (x, y) to (-x, -y), leaving the ratio y/x unchanged",
      ],
      correct: 2,
    },
    sort: {
      prompt:
        "Match each trigonometric identity on the left to the geometric unit-circle reason behind it on the right.",
      pairs: [
        ["cos(-t) = cos(t)", "Even symmetry (x-axis reflection preserves x)"],
        ["sin(-t) = -sin(t)", "Odd symmetry (x-axis reflection negates y)"],
        ["sin(t + 2π) = sin(t)", "Period 2π (full turn returns to same point)"],
        ["tan(t + π) = tan(t)", "Period π (half-turn negates both x and y)"],
      ],
    },
    check: {
      prompt:
        "Use periodicity and odd symmetry to find the exact value of sin(-13π/6).",
      choices: ["-1/2", "1/2", "-√3/2"],
      correct: 0,
    },
    reteach:
      "Fold a drawn unit circle along the horizontal x-axis so the top and bottom halves meet: +θ lands directly on top of -θ. Because they share the exact same horizontal position, cos(-θ) = cos(θ) never flips sign; because one sits above the axis and the other sits equally far below, sin(-θ) = -sin(θ) always flips sign. For huge angles like -13π/6, add or subtract multiples of 2π (= 12π/6) first to shrink the angle down to -π/6.",
    transfer: {
      setting: "In an alternating-current electronics lab",
      prompt:
        "An AC voltage wave V(t) = 12 cos(t) is read at t = π/3, t = -π/3, and t = 7π/3 radians. Using even symmetry and 2π-periodicity, what are all three voltages?",
      choices: [
        "6 V, -6 V, and 6 V",
        "6 V, 6 V, and 6 V",
        "6 V, -6 V, and -6 V",
      ],
      correct: 1,
    },
    show: {
      prompt:
        "Use periodicity and even/odd symmetry to evaluate cos(9π/4) + tan(-3π/4) exactly, and identify which of sine, cosine, or tangent is even.",
      choices: [
        "√2/2 - 1, and sine is the even function",
        "-√2/2 + 1, and tangent is the even function",
        "√2/2 + 1, and cosine is the even function",
      ],
      correct: 2,
      rubric: {
        what: "justifying trigonometric even/odd symmetry and periods from unit-circle geometry and applying them to simplify angles",
        notYet:
          "Pulls a negative sign outside cosine as cos(-t) = -cos(t), or assigns period 2π to tangent when simplifying half-turn shifts.",
        partly:
          "Reduces coterminal angles modulo 2π accurately, yet makes sign slips combining negative angles with tangent's π-periodicity.",
        yes: "Explains even/odd reflection and 2π vs. π periodicity from the unit circle and reduces arbitrary angles accurately.",
      },
    },
  },

  "ccss.math.hsf.tf.b.5": {
    materials:
      "sinusoidal parameter cards (amplitude, midline, period), periodic data charts, and graphing calculators",
    teach:
      "Repeating real-world cycles are modeled by y = A sin(B(t - C)) + D or y = A cos(B(t - C)) + D. Compute parameters straight from extreme values: midline D = (max + min)/2, amplitude |A| = (max - min)/2, and frequency parameter B = 2π / P where P is the period of one complete cycle. Choose positive cosine when starting at a peak, negative cosine when starting at a trough, and sine when starting on the midline moving upward (+A) or downward (-A).",
    guided: {
      prompt:
        "A harbor buoy rises and falls between 2 meters and 10 meters, completing one full cycle every 8 seconds. Find its amplitude A, midline D, and frequency parameter B = 2π / P.",
      choices: [
        "A = 8, D = 6, B = 8π",
        "A = 4, D = 2, B = π/8",
        "A = 4, D = 6, B = π/4",
      ],
      correct: 2,
      hint: "Average 10 and 2 for the midline D, take half of (10 - 2) for amplitude A, and divide 2π by period 8 for B.",
    },
    practice: {
      prompt:
        "A Ferris wheel of radius 15 m has its center 18 m above ground and completes one revolution every 40 seconds. If a rider boards at the lowest point (3 m) at t = 0, which cosine function models height h(t)?",
      choices: [
        "h(t) = -15 cos((π/20)t) + 18",
        "h(t) = 15 cos((π/20)t) + 18",
        "h(t) = -15 sin((π/40)t) + 18",
      ],
      correct: 0,
    },
    sort: {
      prompt:
        "Match each periodic cycle description on the left to its exact sinusoidal parameters or formula on the right.",
      pairs: [
        ["Maximum 22 and minimum 6", "Amplitude 8 and midline y = 14"],
        ["Full cycle period P = 12 hours", "Frequency parameter B = π/6"],
        ["Starts at midline 10, rises to 15, period 2π", "y = 5 sin(t) + 10"],
        ["Starts at peak 14, drops to 2, period π", "y = 6 cos(2t) + 8"],
      ],
    },
    check: {
      prompt:
        "A city's mean temperature cycles from a low of 4°C to a high of 28°C over 12 months, beginning at its midline 16°C and warming upward at t = 0. Which model fits T(t)?",
      choices: [
        "T(t) = 12 cos((π/6)t) + 16",
        "T(t) = 12 sin((π/6)t) + 16",
        "T(t) = 24 sin((π/12)t) + 16",
      ],
      correct: 1,
    },
    reteach:
      "Always run a three-point sanity check at t = 0, t = P/4, and t = P/2 after writing a sinusoidal model. For the Ferris wheel with P = 40, check h(0) = -15 cos(0) + 18 = 3 m (bottom), h(10) = -15 cos(π/2) + 18 = 18 m (midline climbing), and h(20) = -15 cos(π) + 18 = 33 m (top). That 10-second check catches a wrong sign, wrong B, or doubled amplitude immediately.",
    transfer: {
      setting: "At an oceanography tide gauge",
      prompt:
        "Channel depth hits high tide 9.4 m at t = 0 hours, drops to low tide 3.4 m at t = 6 hours, and returns to 9.4 m at t = 12 hours. Write d(t) and compute depth at t = 2 hours.",
      choices: [
        "d(t) = 6 cos((π/6)t) + 6.4, giving 9.4 m at t = 2",
        "d(t) = 3 sin((π/6)t) + 6.4, giving 9.0 m at t = 2",
        "d(t) = 3 cos((π/6)t) + 6.4, giving 7.9 m at t = 2",
      ],
      correct: 2,
    },
    show: {
      prompt:
        "An engine piston oscillates with period 0.5 seconds, midline 20 cm, and amplitude 6 cm, starting at its maximum position 26 cm at t = 0. Write y(t) and evaluate y(0.25).",
      choices: [
        "y(t) = 6 cos(4πt) + 20, giving y(0.25) = 14 cm",
        "y(t) = 6 cos(πt) + 20, giving y(0.25) = 24.24 cm",
        "y(t) = 6 sin(4πt) + 20, giving y(0.25) = 20 cm",
      ],
      correct: 0,
      rubric: {
        what: "constructing sinusoidal models from amplitude, midline, period, and starting phase and evaluating modeled outputs",
        notYet:
          "Uses total range (max - min) as the amplitude, inserts period P directly in place of B = 2π/P, or chooses sine when starting at an extremum.",
        partly:
          "Computes midline and amplitude accurately, yet misses the negative sign for minimum-start cosine or slips dividing 2π by fractional periods.",
        yes: "Determines A, B, D, and sine/cosine choice accurately from periodic specifications and checks outputs at key cycle moments.",
      },
    },
  },

  "ccss.math.hsf.tf.b.6": {
    materials:
      "restricted-branch graph masks for sin/cos/tan, unit-circle semicircle overlays, and scientific calculators",
    teach:
      "Sine, cosine, and tangent repeat values infinitely often, so each must be restricted to a single monotonic interval before defining an inverse function. Sine is restricted to [-π/2, π/2] (strictly increasing from -1 to 1), cosine is restricted to [0, π] (strictly decreasing from 1 to -1), and tangent is restricted to (-π/2, π/2) (strictly increasing across all reals). Those restricted domains become the exact output ranges of arcsin, arccos, and arctan, guaranteeing one unambiguous principal angle for every valid input.",
    guided: {
      prompt:
        "Why is cos(x) restricted to [0, π] instead of [-π/2, π/2] when constructing arccos(x)?",
      choices: [
        "On [0, π], cos(x) decreases strictly over [-1, 1] without repeating values",
        "On [-π/2, 0], cos(x) produces undefined outputs across the fourth quadrant",
        "On [0, π], cos(x) remains strictly positive and never crosses the x-axis",
      ],
      correct: 0,
      hint: "Compare cosine's behavior on the right semicircle [-π/2, π/2] versus the top semicircle [0, π].",
    },
    practice: {
      prompt:
        "Evaluate both arcsin(-1/2) and arccos(-1/2) within their standard principal ranges.",
      choices: [
        "arcsin(-1/2) = 7π/6 and arccos(-1/2) = -π/3",
        "arcsin(-1/2) = -π/6 and arccos(-1/2) = 2π/3",
        "arcsin(-1/2) = 11π/6 and arccos(-1/2) = 4π/3",
      ],
      correct: 1,
    },
    sort: {
      prompt:
        "Match each inverse trigonometric function or expression on the left to its exact domain, principal range, or value on the right.",
      pairs: [
        ["y = arcsin(x)", "Domain [-1, 1], range [-π/2, π/2]"],
        ["y = arccos(x)", "Domain [-1, 1], range [0, π]"],
        ["y = arctan(x)", "Domain (-∞, ∞), range (-π/2, π/2)"],
        ["y = arctan(-1)", "Principal angle -π/4"],
      ],
    },
    check: {
      prompt:
        "Evaluate the nested expression arcsin(sin(5π/6)), respecting the principal range [-π/2, π/2].",
      choices: ["5π/6", "-π/6", "π/6"],
      correct: 2,
    },
    reteach:
      "Picture two shaded halves of the unit circle: arcsin and arctan live on the RIGHT semicircle (-π/2 to π/2, Quadrants IV and I using negative angles below the axis), while arccos lives on the TOP semicircle (0 to π, Quadrants I and II). Whenever you see arcsin(sin(θ)), compute the inner sine number first—sin(5π/6) = 1/2—and then pick the unique angle inside the right semicircle with that sine: π/6.",
    transfer: {
      setting: "In a navigation gyroscope controller",
      prompt:
        "A heading sensor receives a cosine ratio of -√3/2 and applies arccos(-√3/2) to output a unique angle in [0, π]. What angle does it return, and why is 7π/6 excluded?",
      choices: [
        "5π/6 radians, because 7π/6 lies outside the restricted branch [0, π]",
        "7π/6 radians, because both angles share the same cosine value",
        "-π/6 radians, because inverse cosine outputs angles inside [-π/2, π/2]",
      ],
      correct: 0,
    },
    show: {
      prompt:
        "Evaluate both arccos(cos(4π/3)) and arctan(-√3) using standard principal-value intervals.",
      choices: [
        "4π/3 and 2π/3",
        "2π/3 and -π/3",
        "-2π/3 and 5π/3",
      ],
      correct: 1,
      rubric: {
        what: "identifying monotonic domain restrictions for inverse trig functions and evaluating principal-branch values",
        notYet:
          "Cancels arcsin(sin θ) = θ automatically for angles outside [-π/2, π/2], or returns Quadrant III/IV angles outside [0, π] for arccos.",
        partly:
          "Evaluates positive inverse trig values cleanly, yet writes 11π/6 instead of -π/6 for negative arcsin/arctan outputs.",
        yes: "Justifies standard monotonic branches for sine, cosine, and tangent and evaluates standalone and nested inverse trig expressions accurately.",
      },
    },
  },

  "ccss.math.hsf.tf.b.7": {
    materials:
      "unit-circle dual-solution finders, periodic window timelines, scientific calculators (radian mode), and dry-erase boards",
    teach:
      "Inverse trigonometric functions return only ONE principal angle, yet periodic modeling equations usually cross a target level twice per cycle. To solve A sin(Bt) + D = k over a contextual window: isolate the trig ratio first, apply arcsin or arccos to get a reference angle u_1, and use circle symmetry to get the second angle per cycle (π - u_1 for sine; 2π - u_1 for cosine). Then divide by B and add integer multiples of the period P = 2π/B to capture every solution inside the stated interval.",
    guided: {
      prompt:
        "Find ALL solutions of 2 sin(x) + 1 = 2 on the interval 0 ≤ x < 2π.",
      choices: [
        "Only x = π/6",
        "x = π/6 and x = 5π/6",
        "x = π/6 and x = 11π/6",
      ],
      correct: 1,
      hint: "Isolate sin(x) = 1/2, then locate both Quadrant I and Quadrant II angles where y = 1/2.",
    },
    practice: {
      prompt:
        "Isolate the cosine ratio and determine every angle t in [0, 2π) that satisfies 4 cos(t) + 6 = 4.",
      choices: [
        "t = π/3 and t = 5π/3",
        "t = 2π/3 and t = 5π/3",
        "t = 2π/3 and t = 4π/3",
      ],
      correct: 2,
    },
    sort: {
      prompt:
        "Match each isolated trigonometric equation on the left to its complete solution set on [0, 2π) on the right.",
      pairs: [
        ["sin(x) = √2 / 2", "x = π/4 and 3π/4"],
        ["cos(x) = √3 / 2", "x = π/6 and 11π/6"],
        ["tan(x) = 1", "x = π/4 and 5π/4"],
        ["sin(x) = -1/2", "x = 7π/6 and 11π/6"],
      ],
    },
    check: {
      prompt:
        "A Ferris wheel rider's height in meters is h(t) = -10 cos((π/6)t) + 12 over one 12-minute ride (0 ≤ t ≤ 12). At what times t is the rider at height 17 meters?",
      choices: [
        "t = 4 minutes and t = 8 minutes",
        "t = 2 minutes and t = 10 minutes",
        "Only t = 4 minutes",
      ],
      correct: 0,
    },
    reteach:
      "Treat a trigonometric modeling equation as a two-layer substitution: let u = Bt first so the equation looks simple, such as cos(u) = -1/2. Draw a quick unit circle to spot BOTH angles u in [0, 2π)—for cosine = -1/2, the vertical line x = -1/2 cuts the circle at u = 2π/3 and u = 4π/3. Only after writing BOTH u-values do you solve (π/6)t = u to get t = 4 and t = 8.",
    transfer: {
      setting: "In a coastal bridge clearance log",
      prompt:
        "Shipping-channel depth follows d(t) = 3 sin((π/6)t) + 7 meters for 0 ≤ t ≤ 12 hours. A barge needs depth at least 8.5 meters. During which time interval can the barge pass safely?",
      choices: [
        "Between t = 0 and t = 6 hours",
        "Between t = 1 and t = 5 hours",
        "Between t = 2 and t = 4 hours",
      ],
      correct: 1,
    },
    show: {
      prompt:
        "A thermal chamber's temperature obeys T(t) = 8 cos((π/4)t) + 20 (°C) over one 8-hour cycle 0 ≤ t ≤ 8. Using arccos(0.6) ≈ 0.9273 radians, find BOTH times when T(t) = 24.8°C to two decimal places.",
      choices: [
        "t ≈ 0.93 hours and t ≈ 5.36 hours",
        "t ≈ 1.18 hours and t ≈ 2.82 hours",
        "t ≈ 1.18 hours and t ≈ 6.82 hours",
      ],
      correct: 2,
      rubric: {
        what: "solving trigonometric modeling equations with inverse trig functions, symmetry, and technology across full intervals",
        notYet:
          "Stops after finding the single calculator principal value, or forgets to divide by angular frequency B when solving for time t.",
        partly:
          "Isolates the trig ratio and finds the first exact or rounded time accurately, yet computes the symmetric second crossing inaccurately.",
        yes: "Isolates trig equations cleanly, recovers all valid crossings via symmetry and periodicity, and interprets contextual windows accurately.",
      },
    },
  },

  "ccss.math.hsf.tf.c.8": {
    materials:
      "unit-circle right-triangle overlays, Pythagorean-triple cards, quadrant-sign grids, and scientific calculators",
    teach:
      "Because every unit-circle terminal point (cos θ, sin θ) lies at distance 1 from the origin, the Pythagorean theorem x^2 + y^2 = 1 proves the identity sin^2(θ) + cos^2(θ) = 1 for every real number θ. Given one trigonometric value and the angle's quadrant, substitute into sin^2(θ) + cos^2(θ) = 1 to find the missing ratio's magnitude, assign the + or - sign dictated by the quadrant, and compute tan(θ) = sin(θ) / cos(θ). Dividing by cos^2(θ) also yields the companion identity tan^2(θ) + 1 = 1 / cos^2(θ).",
    guided: {
      prompt:
        "Given sin(θ) = 3/5 with θ in Quadrant II, apply the Pythagorean identity to find the exact value of cos(θ).",
      choices: ["4/5", "-2/5", "-4/5"],
      correct: 2,
      hint: "Solve cos^2(θ) = 1 - (3/5)^2 = 16/25, then choose the negative root because x < 0 in Quadrant II.",
    },
    practice: {
      prompt:
        "Suppose cos(θ) = -5/13 and θ lies in Quadrant III. Find the exact values of sin(θ) and tan(θ).",
      choices: [
        "sin(θ) = -12/13 and tan(θ) = 12/5",
        "sin(θ) = 12/13 and tan(θ) = -12/5",
        "sin(θ) = -8/13 and tan(θ) = 8/5",
      ],
      correct: 0,
    },
    sort: {
      prompt:
        "Match each given trigonometric ratio and quadrant on the left to the exact derived ratio on the right.",
      pairs: [
        ["sin(θ) = -8/17 in Quadrant IV", "cos(θ) = 15/17"],
        ["cos(θ) = 7/25 in Quadrant IV", "sin(θ) = -24/25"],
        ["sin(θ) = 1/3 in Quadrant II", "cos(θ) = -2√2 / 3"],
        ["cos(θ) = -4/5 in Quadrant II", "tan(θ) = -3/4"],
      ],
    },
    check: {
      prompt:
        "Dividing sin^2(θ) + cos^2(θ) = 1 by cos^2(θ) (for cos θ ≠ 0) yields which identity, and what is cos(θ) when tan(θ) = -3/4 in Quadrant IV?",
      choices: [
        "tan^2(θ) - 1 = 1 / cos^2(θ), giving cos(θ) = -4/5",
        "tan^2(θ) + 1 = 1 / cos^2(θ), giving cos(θ) = 4/5",
        "tan^2(θ) + 1 = sin^2(θ), giving cos(θ) = 3/5",
      ],
      correct: 1,
    },
    reteach:
      "Always square FIRST before subtracting from 1—never do 1 - 3/5 = 2/5! Write 1 as a fraction with the matching squared denominator: for sin(θ) = 3/5, write 25/25 - 9/25 = 16/25, take the square root to get magnitude 4/5, and pause at the end to circle the quadrant on a mini coordinate cross so your plus or minus sign is guaranteed right.",
    transfer: {
      setting: "In a structural truss analysis",
      prompt:
        "A tension cable meets a horizontal beam at acute angle θ (Quadrant I) with cos(θ) = 0.28. Use the Pythagorean identity to compute exact values of sin(θ) and tan(θ).",
      choices: [
        "sin(θ) = 0.72 and tan(θ) = 18/7",
        "sin(θ) = -0.96 and tan(θ) = -24/7",
        "sin(θ) = 0.96 and tan(θ) = 24/7",
      ],
      correct: 2,
    },
    show: {
      prompt:
        "Given tan(θ) = 5/12 and sin(θ) < 0, determine the quadrant of θ and compute exact values for sin(θ) and cos(θ).",
      choices: [
        "Quadrant III, with sin(θ) = -5/13 and cos(θ) = -12/13",
        "Quadrant I, with sin(θ) = 5/13 and cos(θ) = 12/13",
        "Quadrant IV, with sin(θ) = -5/13 and cos(θ) = 12/13",
      ],
      correct: 0,
      rubric: {
        what: "proving sin^2(θ) + cos^2(θ) = 1 from the unit circle and deriving exact ratios with quadrant signs",
        notYet:
          "Computes 1 - sin(θ) without squaring, or assumes the positive square root regardless of quadrant location.",
        partly:
          "Finds exact magnitudes cleanly from sin^2 + cos^2 = 1, yet slips on quadrant signs when starting from tangent or Quadrant III/IV conditions.",
        yes: "Proves and applies the Pythagorean identity and its tangent form accurately with correct quadrant signs across all four quadrants.",
      },
    },
  },

  "ccss.math.hsf.tf.c.9": {
    materials:
      "angle-sum and angle-difference identity reference cards, special-angle radical charts, and dry-erase boards",
    teach:
      "Trigonometric functions do NOT distribute across parentheses—for instance, cos(A + B) ≠ cos A + cos B. Instead, unit-circle chord geometry proves the exact angle-combination identities: sin(A ± B) = sin A cos B ± cos A sin B, cos(A ± B) = cos A cos B ∓ sin A sin B (note the opposite middle sign for cosine), and tan(A ± B) = (tan A ± tan B) / (1 ∓ tan A tan B). Decomposing non-special angles such as 75° = 45° + 30° or 105° = 60° + 45° produces exact radical values immediately.",
    guided: {
      prompt:
        "Apply the sine addition formula with 75° = 45° + 30° to calculate the exact value of sin(75°).",
      choices: [
        "(√6 + √2) / 4",
        "(√6 - √2) / 4",
        "(√2 + 1) / 2",
      ],
      correct: 0,
      hint: "Compute sin(45°)cos(30°) + cos(45°)sin(30°) using (√2/2)(√3/2) + (√2/2)(1/2).",
    },
    practice: {
      prompt:
        "Use the cosine addition formula with 105° = 60° + 45° to determine the exact value of cos(105°).",
      choices: [
        "(√2 + √6) / 4",
        "(√2 - √6) / 4",
        "(√6 - √2) / 4",
      ],
      correct: 1,
    },
    sort: {
      prompt:
        "Match each expanded trigonometric combination on the left to its collapsed single-angle equivalent on the right.",
      pairs: [
        ["sin(40°)cos(25°) + cos(40°)sin(25°)", "sin(65°)"],
        ["cos(50°)cos(20°) + sin(50°)sin(20°)", "cos(30°)"],
        ["cos(70°)cos(10°) - sin(70°)sin(10°)", "cos(80°)"],
        ["(tan(55°) - tan(10°)) / (1 + tan(55°)tan(10°))", "tan(45°) = 1"],
      ],
    },
    check: {
      prompt:
        "Angles A and B both lie in Quadrant I with sin(A) = 3/5, cos(A) = 4/5, sin(B) = 5/13, and cos(B) = 12/13. Calculate the exact value of sin(A + B).",
      choices: ["16/65", "63/65", "56/65"],
      correct: 2,
    },
    reteach:
      "Use a short pattern cue to lock in the formulas: 'Sine mixes (sin cos ± cos sin) and KEEPS the sign; Cosine pairs (cos cos ∓ sin sin) and FLIPS the sign.' Check sign reasonableness right after simplifying—since 105° sits in Quadrant II where cosine is negative, (√2 - √6)/4 < 0 immediately passes the sign check whereas (√6 - √2)/4 > 0 does not.",
    transfer: {
      setting: "In a robotic arm kinematics check",
      prompt:
        "A two-link arm bends through acute angles α and β with tan(α) = 1/2 and tan(β) = 1/3. Apply the tangent addition formula to compute tan(α + β) and deduce α + β.",
      choices: [
        "tan(α + β) = 1, so α + β = 45° (π/4 radians)",
        "tan(α + β) = 5/6, so α + β ≈ 39.8°",
        "tan(α + β) = 5/7, so α + β ≈ 35.5°",
      ],
      correct: 0,
    },
    show: {
      prompt:
        "Apply cos(A - B) with A = π/2 and B = θ to prove the cofunction identity for cos(π/2 - θ), and apply cos(α + β) with α = β = θ to derive the double-angle formula for cos(2θ).",
      choices: [
        "cos(π/2 - θ) = -sin(θ), and cos(2θ) = cos^2(θ) + sin^2(θ)",
        "cos(π/2 - θ) = sin(θ), and cos(2θ) = cos^2(θ) - sin^2(θ)",
        "cos(π/2 - θ) = cos(θ), and cos(2θ) = 2 cos(θ)",
      ],
      correct: 1,
      rubric: {
        what: "proving and applying angle addition and subtraction formulas for sine, cosine, and tangent",
        notYet:
          "Distributes trig functions linearly as sin(A + B) = sin A + sin B, or uses the same middle sign inside cosine's addition formula.",
        partly:
          "Evaluates special-angle sums accurately, yet flips signs in cosine formulas or drops the denominator term in tangent identities.",
        yes: "Applies sine, cosine, and tangent addition and subtraction formulas accurately to compute exact values and derive companion identities.",
      },
    },
  },
};
