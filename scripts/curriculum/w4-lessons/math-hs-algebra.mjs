/**
 * Wave 4 authored skill lessons — High School Math: Algebra (29 skills).
 *
 * Compiled alongside `math-hs-number.mjs` into
 * `math-g9-algebra-lessons-fall-2026.ts` by
 * `scripts/curriculum/k12-9-wave4-lesson-packs.mjs`.
 */
export const lessons = {
  // =========================================================================
  // ARITHMETIC WITH POLYNOMIALS AND RATIONAL EXPRESSIONS (HSA-APR — 7 skills)
  // =========================================================================

  "ccss.math.hsa.apr.a.1": {
    materials:
      "polynomial algebra tiles, degree-sorted term strips, box-method grids, and dry-erase boards",
    teach:
      "Polynomials behave much like integers under arithmetic: adding, subtracting, or multiplying two polynomials always produces another polynomial because every variable exponent remains a whole number. Division breaks closure because dividing by a variable can create negative exponents or fractions with variables in the denominator. When subtracting a polynomial, distribute the negative sign across every term inside the parentheses before combining like degrees. When multiplying multi-term polynomials, use a box grid or term-by-term distribution so every partial product is captured.",
    guided: {
      prompt:
        "Compute the difference (5x^2 - 3x + 8) - (2x^2 + 6x - 4) in standard descending form.",
      choices: [
        "3x^2 - 9x + 12",
        "3x^2 + 3x + 4",
        "3x^2 - 9x + 4",
      ],
      correct: 0,
      hint: "Rewrite the subtracted group as -2x^2 - 6x + 4 before combining matching powers of x.",
    },
    practice: {
      prompt:
        "Expand and simplify the polynomial product (2x - 5)(3x^2 + x - 4) completely.",
      choices: [
        "6x^3 - 13x^2 - 3x + 20",
        "6x^3 - 13x^2 - 13x + 20",
        "6x^3 - 17x^2 - 13x - 20",
      ],
      correct: 1,
    },
    sort: {
      prompt:
        "Pair each polynomial calculation with its simplified result or closure verdict.",
      pairs: [
        ["(4x^3 - x + 2) + (-x^3 + 5x - 7)", "3x^3 + 4x - 5"],
        ["(x^2 + 3x) - (4x^2 - 2x)", "-3x^2 + 5x"],
        ["(x + 6)(x - 2)", "x^2 + 4x - 12"],
        ["(x^2 + 5) ÷ x", "Not a polynomial (breaks closure)"],
      ],
    },
    check: {
      prompt:
        "Which explanation accurately describes why polynomials are closed under some operations and not others?",
      choices: [
        "Polynomials stay closed under division because variable powers cancel out cleanly.",
        "Polynomials stay closed under subtraction only when every leading coefficient is positive.",
        "Polynomials stay closed under addition, subtraction, and multiplication because exponents stay whole numbers.",
      ],
      correct: 2,
    },
    reteach:
      "Line up matching powers in columns just like place values in integer arithmetic. Write every subtracted term with its flipped sign on a fresh line: -(2x^2 + 6x - 4) becomes -2x^2 - 6x + 4. For products, draw a 2-by-3 rectangle labeled with each term along the edges, fill every cell, and add along diagonals of equal degree. Checking with x = 1 verifies your simplified sum immediately.",
    transfer: {
      setting: "In a packaging design studio",
      prompt:
        "A rectangular shipping carton has base dimensions (2w + 3) cm by (w + 4) cm and height w cm. Which polynomial expresses its interior volume V(w) in cubic centimeters?",
      choices: [
        "V(w) = 2w^3 + 7w^2 + 12w",
        "V(w) = 2w^3 + 11w^2 + 12w",
        "V(w) = 2w^3 + 11w^2 + 7w",
      ],
      correct: 1,
    },
    show: {
      prompt:
        "An audio lab models total signal gain as G(t) = (3t + 1)(t^2 - 2t + 5) - (t^3 - 4t + 2). What is the simplified polynomial for G(t)?",
      choices: [
        "G(t) = 2t^3 - 5t^2 + 9t + 3",
        "G(t) = 2t^3 - 7t^2 + 17t + 7",
        "G(t) = 2t^3 - 5t^2 + 17t + 3",
      ],
      correct: 2,
      rubric: {
        what: "adding, subtracting, and multiplying polynomials accurately and explaining polynomial closure",
        notYet:
          "Drops subtraction signs on later terms, omits middle cross-products, or claims polynomials remain closed under division.",
        partly:
          "Distributes products across all terms yet slips when combining signed like degrees or stating why closure holds.",
        yes: "Expands and combines multi-step polynomial expressions cleanly and explains closure under addition, subtraction, and multiplication.",
      },
    },
  },

  "ccss.math.hsa.apr.b.2": {
    materials:
      "synthetic-division templates, polynomial evaluation tables, remainder-factor cards, and calculators",
    teach:
      "Dividing any polynomial p(x) by a linear binomial (x - a) always satisfies p(x) = (x - a)q(x) + r, where r is a constant remainder. Substituting x = a makes the (x - a)q(x) piece vanish, proving the Remainder Theorem: p(a) equals the remainder r. As a direct consequence, (x - a) is an exact factor of p(x) if and only if p(a) = 0. Watch signs closely: dividing by (x + 3) rewrites as (x - (-3)), so you evaluate p(-3).",
    guided: {
      prompt:
        "Given p(x) = x^3 - 4x^2 + 2x + 7, use the Remainder Theorem to find the remainder when p(x) is divided by (x - 3).",
      choices: [
        "Remainder -2",
        "Remainder 4",
        "Remainder 16",
      ],
      correct: 1,
      hint: "For divisor (x - 3), evaluate p(3) by substituting 3 for every x in the polynomial.",
    },
    practice: {
      prompt:
        "For f(x) = 2x^3 + 5x^2 - 4x - 3, test the candidate divisor (x + 3) by evaluating f at the matching input.",
      choices: [
        "f(-3) = -18, so (x + 3) leaves a nonzero remainder",
        "f(3) = 84, so (x + 3) is not a linear factor of f(x)",
        "f(-3) = 0, so (x + 3) is an exact linear factor of f(x)",
      ],
      correct: 2,
    },
    sort: {
      prompt:
        "Connect each divisor test to the remainder or factor conclusion it guarantees.",
      pairs: [
        ["Divide p(x) by (x - 4) when p(4) = 0", "(x - 4) is an exact factor"],
        ["Divide p(x) by (x + 2) when p(-2) = 9", "Division leaves remainder 9"],
        ["Divide p(x) by (x - 5) when p(5) = -6", "Division leaves remainder -6"],
        ["Divide p(x) by (x + 1) when p(-1) = 0", "(x + 1) is an exact factor"],
      ],
    },
    check: {
      prompt:
        "Suppose q(x) = x^3 + kx^2 - 5x + 6 leaves a remainder of 8 when divided by (x - 2). Which value of k satisfies this condition?",
      choices: [
        "k = 1",
        "k = 2",
        "k = -1",
      ],
      correct: 0,
    },
    reteach:
      "Always set the linear divisor equal to zero first to find the exact test input: x + 3 = 0 gives x = -3, whereas x - 4 = 0 gives x = 4. Wrap negative inputs in parentheses when raising them to powers so (-3)^2 becomes +9 and (-3)^3 becomes -27. Remember that a zero output means zero remainder, which certifies a factor.",
    transfer: {
      setting: "In a signal-filter verification lab",
      prompt:
        "A stability polynomial H(s) = s^3 - 2s^2 - 11s + 12 must be checked against candidate linear factors (s - 4) and (s + 4). Which candidate divides H(s) evenly?",
      choices: [
        "Only (s + 4), because evaluating H(-4) yields 0",
        "Neither candidate, because both evaluations stay nonzero",
        "Only (s - 4), because evaluating H(4) yields 0",
      ],
      correct: 2,
    },
    show: {
      prompt:
        "The polynomial g(x) = 3x^3 - 7x^2 + mx - 10 has (x - 2) as an exact factor. Find the constant m, then determine the remainder when g(x) is divided by (x + 1).",
      choices: [
        "m = 7, and dividing by (x + 1) leaves remainder -27",
        "m = 7, and dividing by (x + 1) leaves remainder -13",
        "m = -7, and dividing by (x + 1) leaves remainder -13",
      ],
      correct: 0,
      rubric: {
        what: "applying the Remainder and Factor Theorems to test linear factors and solve for unknown coefficients",
        notYet:
          "Substitutes the opposite sign from the divisor or attempts long division without connecting p(a) to the remainder.",
        partly:
          "Evaluates p(a) accurately for a positive divisor yet slips on signs with (x + c) or on solving for a missing parameter.",
        yes: "Uses p(a) = r fluently to solve for unknown parameters, certify exact linear factors, and determine remainders for any sign.",
      },
    },
  },

  "ccss.math.hsa.apr.b.3": {
    materials:
      "factored polynomial cards, sign-chart strips, coordinate grids, and graphing calculators",
    teach:
      "Factoring a polynomial reveals its real zeros immediately through the Zero Product Property: each factor (x - r) produces an x-intercept at x = r. The exponent on a factor — its multiplicity — governs what the curve does at that intercept: odd multiplicities cross the x-axis, while even multiplicities touch the axis and turn back. Pairing those intercepts with the y-intercept and the leading term's end behavior yields a clear sketch of the entire graph.",
    guided: {
      prompt:
        "What are all real zeros of the factored polynomial P(x) = -2x(x + 4)(x - 5)?",
      choices: [
        "x = -2, x = 4, and x = -5",
        "x = 0, x = 4, and x = -5",
        "x = 0, x = -4, and x = 5",
      ],
      correct: 2,
      hint: "Set each variable factor — x, (x + 4), and (x - 5) — separately equal to zero.",
    },
    practice: {
      prompt:
        "Examine f(x) = (x + 3)^2(x - 2). How does its graph meet the x-axis at each zero?",
      choices: [
        "Touches and turns at x = -3, then crosses at x = 2",
        "Crosses at x = -3, then touches and turns at x = 2",
        "Crosses straight through at both x = 3 and x = -2",
      ],
      correct: 0,
    },
    sort: {
      prompt:
        "Link every factored polynomial description to the graph behavior it produces.",
      pairs: [
        ["f(x) = (x - 1)(x + 2)(x - 4)", "Degree 3; rises right and falls left"],
        ["g(x) = -(x + 1)^2(x - 3)^2", "Degree 4; falls on both ends"],
        ["h(x) = (x - 5)^2", "Touches x-axis at x = 5 and turns"],
        ["k(x) = -x(x + 3)(x - 2)", "Degree 3; falls right and rises left"],
      ],
    },
    check: {
      prompt:
        "Factor Q(x) = x^3 - x^2 - 6x completely to identify its real zeros and right-hand end behavior as x increases without bound.",
      choices: [
        "Zeros at -3, 0, and 2; graph rises to +∞ on the right",
        "Zeros at -2, 0, and 3; graph rises to +∞ on the right",
        "Zeros at -2, 0, and 3; graph falls to -∞ on the right",
      ],
      correct: 1,
    },
    reteach:
      "Build a quick sign chart along a number line marked with the zeros in order. Pick one test number inside each interval — such as -4, -1, 1, and 4 — and track only whether each factor is positive or negative. Multiplying those signs tells you immediately where the graph sits above or below the x-axis without guessing.",
    transfer: {
      setting: "In a coastal terrain modeling studio",
      prompt:
        "A cross-section elevation profile follows E(x) = 0.25(x + 2)(x - 1)^2(x - 4) across -3 ≤ x ≤ 5. Where does the profile meet sea level (E = 0), and at which zero does it stay on one side of sea level without crossing?",
      choices: [
        "Meets sea level at -2, 1, and 4; touches without crossing at x = 1",
        "Meets sea level at -2, 1, and 4; touches without crossing at x = 4",
        "Meets sea level at 2, -1, and -4; touches without crossing at x = -1",
      ],
      correct: 0,
    },
    show: {
      prompt:
        "A cubic polynomial R(x) has leading coefficient -1, a double zero at x = 2, a single zero at x = -3, and y-intercept (0, -12). Which factored rule defines R(x), and on which interval is R(x) strictly positive?",
      choices: [
        "R(x) = -(x + 2)^2(x - 3), with R(x) > 0 for x > 3",
        "R(x) = -(x - 2)^2(x + 3), with R(x) > 0 for x < -3",
        "R(x) = -(x - 2)^2(x + 3), with R(x) > 0 for -3 < x < 2",
      ],
      correct: 1,
      rubric: {
        what: "extracting polynomial zeros, multiplicities, sign intervals, and end behavior from factored expressions",
        notYet:
          "Reads the constants inside factors with reversed signs or ignores factor multiplicity when describing axis crossings.",
        partly:
          "Lists real zeros accurately from factored form yet reverses end behavior or misidentifies the sign on one interval.",
        yes: "Factors polynomials cleanly, maps zeros and multiplicities to crossing or turning behavior, and determines exact sign intervals.",
      },
    },
  },

  "ccss.math.hsa.apr.c.4": {
    materials:
      "polynomial identity proof cards, Pythagorean triple worksheets, geometric area squares, and calculators",
    teach:
      "A polynomial identity states that two algebraic expressions produce identical values for every real input, not merely for a few sample numbers. Proving an identity requires transforming one side into the other through valid algebraic operations such as distribution, factoring, and combining like terms. Established identities—including difference of squares, sum and difference of cubes, and Euclid's Pythagorean triple identity (x^2 + y^2)^2 = (x^2 - y^2)^2 + (2xy)^2—unlock mental arithmetic and generate infinite families of integer triangles.",
    guided: {
      prompt:
        "To prove Euclid's identity (x^2 - y^2)^2 + (2xy)^2 = (x^2 + y^2)^2, expand and combine the left side first. Which simplified polynomial appears right before factoring it as (x^2 + y^2)^2?",
      choices: [
        "x^4 + 2x^2y^2 + y^4",
        "x^4 - 2x^2y^2 + y^4",
        "x^4 + 4x^2y^2 + y^4",
      ],
      correct: 0,
      hint: "Expand (x^2 - y^2)^2 as x^4 - 2x^2y^2 + y^4, then add (2xy)^2 = 4x^2y^2 to the middle term.",
    },
    practice: {
      prompt:
        "Apply the difference-of-squares identity a^2 - b^2 = (a - b)(a + b) to evaluate 73^2 - 27^2 efficiently without squaring either number.",
      choices: [
        "Square (73 - 27) directly to obtain 2,116",
        "Double the sum (73 + 27) to obtain 200",
        "Compute (73 - 27)(73 + 27) = 46 × 100 = 4,600",
      ],
      correct: 2,
    },
    sort: {
      prompt:
        "Associate each algebraic expression with the identity form that equals it for every input.",
      pairs: [
        ["(a + b)^2 - (a - b)^2", "4ab"],
        ["a^3 - b^3", "(a - b)(a^2 + ab + b^2)"],
        ["a^3 + b^3", "(a + b)(a^2 - ab + b^2)"],
        ["(a + b)(a - b) + b^2", "a^2"],
      ],
    },
    check: {
      prompt:
        "Substitute x = 5 and y = 2 into the Pythagorean triple generator (x^2 - y^2, 2xy, x^2 + y^2). Which integer right triangle does it produce?",
      choices: [
        "(15, 20, 25)",
        "(21, 20, 29)",
        "(21, 10, 29)",
      ],
      correct: 1,
    },
    reteach:
      "Testing two numbers like x = 0 and x = 1 can disprove a false equation, yet numeric checks alone never constitute a proof because infinitely many values remain untested. Work strictly on one side of the proposed identity—expanding squares completely with their middle 2ab terms—until it matches the other side symbol for symbol.",
    transfer: {
      setting: "In a structural steel fabrication shop",
      prompt:
        "A fabricator checks a rectangular truss frame using the integer right triangle produced by (x^2 - y^2, 2xy, x^2 + y^2) with x = 6 and y = 1. What are the three exact side lengths?",
      choices: [
        "12, 34, and 37",
        "6, 35, and 37",
        "12, 35, and 37",
      ],
      correct: 2,
    },
    show: {
      prompt:
        "Establish algebraically how the product (n - 1)(n + 1) relates to n^2 for every integer n, then use that identity to evaluate 99 × 101.",
      choices: [
        "(n - 1)(n + 1) = n^2 - 2n - 1, producing 9,799",
        "(n - 1)(n + 1) = n^2 - 1, producing 9,999",
        "(n - 1)(n + 1) = n^2 + 1, producing 10,001",
      ],
      correct: 1,
      rubric: {
        what: "proving polynomial identities symbolically and using them to explain numerical patterns and triples",
        notYet:
          "Substitutes a single number instead of proving symbolically, or drops middle cross-terms when squaring binomials.",
        partly:
          "Expands symbolic expressions with minor sign slips or applies an identity numerically without connecting it to the proof.",
        yes: "Proves polynomial identities cleanly through equivalent algebraic steps and applies them accurately to numeric patterns and Pythagorean triples.",
      },
    },
  },

  "ccss.math.hsa.apr.c.5": {
    materials:
      "Pascal's triangle charts, combination coefficient tables, term-structure organizers, and calculators",
    teach:
      "The Binomial Theorem expands any whole-number power (a + b)^n into n + 1 terms without repetitive multiplication. Each term has the form C(n, k) · a^(n - k) · b^k for k = 0, 1, ..., n, where the coefficients C(n, k) match row n of Pascal's triangle (1, 4, 6, 4, 1 for n = 4; 1, 5, 10, 10, 5, 1 for n = 5). As you move across the expansion, exponents on a decrease from n to 0 while exponents on b increase from 0 to n, always summing to n. Always raise any inner coefficient or minus sign inside a or b to its term's exponent.",
    guided: {
      prompt:
        "Using row 4 of Pascal's triangle (1, 4, 6, 4, 1), what is the full expansion of (x + 2)^4?",
      choices: [
        "x^4 + 4x^3 + 6x^2 + 4x + 16",
        "x^4 + 8x^3 + 12x^2 + 16x + 16",
        "x^4 + 8x^3 + 24x^2 + 32x + 16",
      ],
      correct: 2,
      hint: "Multiply each Pascal number by the matching power of 2: 2^0, 2^1, 2^2, 2^3, and 2^4.",
    },
    practice: {
      prompt:
        "Find the exact x^3 term in the binomial expansion of (2x - 1)^5.",
      choices: [
        "80x^3",
        "-80x^3",
        "40x^3",
      ],
      correct: 0,
    },
    sort: {
      prompt:
        "Align each requested binomial-expansion term with its simplified coefficient and variables.",
      pairs: [
        ["x^2 term of (x + 3)^4", "54x^2"],
        ["x^3 term of (x - 2)^4", "-8x^3"],
        ["Constant term of (3x - 2)^3", "-8"],
        ["x^4 term of (2x + 1)^5", "80x^4"],
      ],
    },
    check: {
      prompt:
        "What is the numerical coefficient of the a^2b^3 term in the expansion of (a + 2b)^5?",
      choices: [
        "40",
        "80",
        "160",
      ],
      correct: 1,
    },
    reteach:
      "Write every single binomial term as three explicit factors before multiplying: [Pascal coefficient] × [first term]^p × [second term]^q, checking that p + q = n. For the x^3 term of (2x - 1)^5, that template gives [10] × [(2x)^3] × [(-1)^2] = 10 × 8x^3 × 1 = 80x^3. Separating the three pieces keeps powers of coefficients and negative signs completely transparent.",
    transfer: {
      setting: "In a quality-assurance reliability lab",
      prompt:
        "A sensor panel with 4 independent switches is modeled by (0.9 + 0.1)^4, where the term C(4, 2)(0.9)^2(0.1)^2 gives the probability of exactly 2 switch faults. What exact decimal value does that term equal?",
      choices: [
        "0.0486",
        "0.0081",
        "0.0324",
      ],
      correct: 0,
    },
    show: {
      prompt:
        "Expand (x - 3)^3 completely in standard form, and determine the numerical coefficient of x^2y^2 in (3x - y)^4.",
      choices: [
        "x^3 - 9x^2 + 27x - 27, and x^2y^2 coefficient is -54",
        "x^3 - 3x^2 + 9x - 27, and x^2y^2 coefficient is 18",
        "x^3 - 9x^2 + 27x - 27, and x^2y^2 coefficient is 54",
      ],
      correct: 2,
      rubric: {
        what: "expanding binomial powers and extracting targeted terms via Pascal's triangle and C(n, k)",
        notYet:
          "Raises only the first and last terms to power n or omits raising inner coefficients and negative signs to their exponents.",
        partly:
          "Selects the right Pascal row and exponent pattern yet drops a sign or inner-coefficient power on one term.",
        yes: "Applies C(n, k) · a^(n - k) · b^k cleanly to expand complete binomials and isolate any requested term.",
      },
    },
  },

  "ccss.math.hsa.apr.d.6": {
    materials:
      "polynomial long-division grids, synthetic-division strips, quotient-remainder check cards, and dry-erase boards",
    teach:
      "Any rational expression a(x) / b(x) whose numerator has degree greater than or equal to its denominator rewrites uniquely as q(x) + r(x) / b(x), where the remainder r(x) has strictly lower degree than b(x). You can find q(x) and r(x) by polynomial long division, by synthetic division for linear divisors (x - c), or by inspection—rewriting the numerator as a multiple of the denominator plus a leftover piece. Separating quotient from remainder exposes the expression's large-x asymptote and verifies cleanly through b(x)q(x) + r(x) = a(x).",
    guided: {
      prompt:
        "Rewrite the rational expression (2x + 7) / (x + 2) in quotient-plus-remainder form q(x) + r / (x + 2).",
      choices: [
        "2 + 5 / (x + 2)",
        "2 + 3 / (x + 2)",
        "2 + 7 / (x + 2)",
      ],
      correct: 1,
      hint: "Rewrite the numerator 2x + 7 as 2(x + 2) + 3, then split the fraction across the plus sign.",
    },
    practice: {
      prompt:
        "Divide x^2 + 5x + 10 by (x + 3) and write the result in quotient-plus-remainder form.",
      choices: [
        "x + 2 + 4 / (x + 3)",
        "x + 2 + 16 / (x + 3)",
        "x + 8 + 34 / (x + 3)",
      ],
      correct: 0,
    },
    sort: {
      prompt:
        "Match each improper rational expression to its quotient-plus-remainder decomposition.",
      pairs: [
        ["(3x - 1) / (x - 2)", "3 + 5 / (x - 2)"],
        ["(x^2 - 4x + 7) / (x - 1)", "x - 3 + 4 / (x - 1)"],
        ["(2x^2 + 3x + 5) / x", "2x + 3 + 5 / x"],
        ["(x^2 + 2) / (x + 1)", "x - 1 + 3 / (x + 1)"],
      ],
    },
    check: {
      prompt:
        "Which expression equals (3x^2 - 5x - 1) / (x - 2) in quotient-plus-remainder form?",
      choices: [
        "3x - 11 - 23 / (x - 2)",
        "3x + 1 - 3 / (x - 2)",
        "3x + 1 + 1 / (x - 2)",
      ],
      correct: 2,
    },
    reteach:
      "Insert a 0 placeholder for any missing power of x—such as writing 2x^3 - 3x^2 + 0x + 4—so columns stay aligned during long or synthetic division. After finishing, run the reverse check: multiply your quotient by the divisor and add the remainder. If it reproduces the original numerator identically, every subtraction sign was handled cleanly.",
    transfer: {
      setting: "In an industrial chemical blending plant",
      prompt:
        "Average production cost per liter for a batch of n liters is A(n) = (18n + 450) / (n + 10). Rewrite A(n) as q + r / (n + 10) to reveal the fixed per-liter baseline cost as batch size grows.",
      choices: [
        "18 + 450 / (n + 10)",
        "18 + 270 / (n + 10)",
        "18 + 630 / (n + 10)",
      ],
      correct: 1,
    },
    show: {
      prompt:
        "Rewrite (2x^3 - 3x^2 + 4) / (x - 2) in quotient-plus-remainder form, keeping track of the missing linear term.",
      choices: [
        "2x^2 + x + 2 + 8 / (x - 2)",
        "2x^2 + x + 6 / (x - 2)",
        "2x^2 - 7x + 14 - 24 / (x - 2)",
      ],
      correct: 0,
      rubric: {
        what: "rewriting rational expressions in quotient-plus-remainder form via polynomial division or inspection",
        notYet:
          "Cancels individual terms across sums, omits missing-degree placeholders, or drops the divisor under the remainder.",
        partly:
          "Finds the leading quotient terms accurately yet slips on a subtraction sign or omits the 0x placeholder.",
        yes: "Produces exact q(x) + r(x) / b(x) decompositions including missing-degree placeholders and checks them via b(x)q(x) + r(x).",
      },
    },
  },

  "ccss.math.hsa.apr.d.7": {
    materials:
      "rational-expression factoring mats, LCD organizer charts, domain-restriction badges, and dry-erase boards",
    teach:
      "Rational expressions operate under the same closure structure as rational numbers: adding, subtracting, multiplying, or dividing by any nonzero rational expression produces another rational expression. Always factor every numerator and denominator completely before reducing common factors or building a least common denominator. Record every excluded value that makes any denominator equal to zero before canceling—and during division, also exclude any value that zeroes out the divisor's numerator because inverting moves it into the denominator.",
    guided: {
      prompt:
        "Combine 3 / (x - 2) + 5 / (x + 4) into a single rational expression and identify the excluded values of x.",
      choices: [
        "8 / (2x + 2), with x ≠ -1",
        "(8x + 22) / [(x - 2)(x + 4)], with x ≠ 2 and x ≠ -4",
        "(8x + 2) / [(x - 2)(x + 4)], with x ≠ 2 and x ≠ -4",
      ],
      correct: 2,
      hint: "Multiply 3 by (x + 4) and 5 by (x - 2) over the common denominator (x - 2)(x + 4), then combine like terms.",
    },
    practice: {
      prompt:
        "Simplify the product [(x^2 - 9) / (x^2 + 5x + 6)] · [(x + 2) / (x - 3)] while preserving every domain restriction from the original expression.",
      choices: [
        "1 for every real number x without restriction",
        "1, with excluded values x ≠ -3, x ≠ -2, and x ≠ 3",
        "(x + 3) / (x - 3), with excluded value x ≠ 3",
      ],
      correct: 1,
    },
    sort: {
      prompt:
        "Connect each rational-expression calculation to its reduced result and excluded values.",
      pairs: [
        ["(4 / x) - (1 / (x + 3))", "(3x + 12) / [x(x + 3)], x ≠ 0, -3"],
        ["[(x + 5) / 6] · [12 / (x^2 - 25)]", "2 / (x - 5), x ≠ 5, -5"],
        ["[(x - 1) / (x + 2)] ÷ [(x - 1) / (x - 4)]", "(x - 4) / (x + 2), x ≠ -2, 1, 4"],
        ["(2x / (x - 5)) + (10 / (5 - x))", "2, x ≠ 5"],
      ],
    },
    check: {
      prompt:
        "Compute the difference [2x / (x^2 - 16)] - [1 / (x - 4)] in lowest terms along with all domain restrictions.",
      choices: [
        "1 / (x + 4), with x ≠ 4 and x ≠ -4",
        "(x + 4) / [(x - 4)(x + 4)], with x ≠ -4",
        "1 / (x - 4), with x ≠ 4 and x ≠ -4",
      ],
      correct: 0,
    },
    reteach:
      "Treat domain restrictions as a permanent safety stamp collected before any cancellation happens. Even when (x - 4) cancels from numerator and denominator, substituting x = 4 into the original expression still divides by zero. For division (A / B) ÷ (C / D), list zeros of B, D, and C right after rewriting as (A / B) · (D / C).",
    transfer: {
      setting: "In an electrical circuit design lab",
      prompt:
        "Two parallel resistors with resistances R ohms and (R + 6) ohms satisfy 1 / R_eq = 1 / R + 1 / (R + 6). Combine the fractions and invert to write a single simplified rational expression for R_eq (with R > 0).",
      choices: [
        "R_eq = (2R + 6) / [R(R + 6)]",
        "R_eq = (R^2 + 6) / (R + 6)",
        "R_eq = R(R + 6) / (2R + 6)",
      ],
      correct: 2,
    },
    show: {
      prompt:
        "Divide [(x^2 - 4x) / (x^2 - 16)] by [(x^2 - 2x) / (x + 4)], simplify completely, and list every excluded value of x.",
      choices: [
        "1 / (x - 2), excluding only x = 2",
        "1 / (x - 2), excluding x = -4, 0, 2, and 4",
        "(x - 4) / (x - 2), excluding x = -4, 2, and 4",
      ],
      correct: 1,
      rubric: {
        what: "performing arithmetic on rational expressions while tracking every excluded domain value",
        notYet:
          "Adds denominators directly, cancels unfactored terms across sums, or omits all domain restrictions.",
        partly:
          "Factors and reduces rational expressions cleanly yet drops restrictions from canceled factors or inverted numerators.",
        yes: "Combines and simplifies rational expressions accurately across all four operations while recording every domain restriction.",
      },
    },
  },

  // =========================================================================
  // CREATING EQUATIONS (HSA-CED — 4 skills)
  // =========================================================================

  "ccss.math.hsa.ced.a.1": {
    materials:
      "problem-translation organizers, variable definition strips, unit-consistency checklists, and graphing calculators",
    teach:
      "Translating a quantitative situation into a one-variable equation or inequality starts by naming one clear unknown with its unit and expressing every other quantity in terms of that variable. Match the verbal constraint to the exact symbol (=, ≤, ≥, <, >) before solving. Depending on the structure of the relationship, the model may be linear (fixed cost plus unit rate), quadratic (dimensions multiplied for area), exponential (repeated growth factor), or rational (combined work rates where each rate equals 1 divided by solo time).",
    guided: {
      prompt:
        "A robotics club has a $620 budget for competition sensors. Shipping is a flat $45, and each lidar module costs $72. Which inequality finds the maximum whole number of modules m the club can buy?",
      choices: [
        "45 + 72m ≤ 620, allowing at most 7 modules",
        "45 + 72m ≥ 620, requiring at least 8 modules",
        "45m + 72 ≤ 620, allowing at most 12 modules",
      ],
      correct: 0,
      hint: "Add the flat $45 shipping fee to $72 times m, keep the sum at or below $620, and round down to whole modules.",
    },
    practice: {
      prompt:
        "A rectangular community mural has length 6 feet greater than its width w and covers an area of 135 square feet. Which equation models w, and what is the positive width?",
      choices: [
        "2w + 2(w + 6) = 135, giving w = 30.75 feet",
        "w(w - 6) = 135, giving w = 15 feet",
        "w(w + 6) = 135, giving w = 9 feet",
      ],
      correct: 2,
    },
    sort: {
      prompt:
        "Pair every problem scenario with the one-variable algebraic model that represents it.",
      pairs: [
        ["Two pumps fill a tank in 4 h; solo times are t and t + 6", "1/t + 1/(t + 6) = 1/4"],
        ["A $500 deposit earning 6% yearly grows to $800 in t years", "500(1.06)^t = 800"],
        ["Three consecutive odd integers total 87", "n + (n + 2) + (n + 4) = 87"],
        ["Keep cloud hosting ($30 base + $0.08/GB) under $90", "30 + 0.08g < 90"],
      ],
    },
    check: {
      prompt:
        "A chemist dilutes 12 liters of a 40% saline solution by adding x liters of pure water (0% saline) to obtain a 15% saline solution. Which equation determines x, and how much water is needed?",
      choices: [
        "0.40(12 + x) = 0.15(12), giving x = 7.5 liters",
        "4.8 / (12 + x) = 0.15, giving x = 20 liters",
        "0.40(12) + x = 0.15(12 + x), giving x = 3.5 liters",
      ],
      correct: 1,
    },
    reteach:
      "Check units on both sides of your equation before doing any algebra. In a mixture model, pure solute divided by total volume equals concentration; in a work-rate model, each machine's fraction of the job per hour adds up to the combined fraction per hour. Matching units immediately flags swapped rates or missing constants.",
    transfer: {
      setting: "In a campus print shop",
      prompt:
        "Press A prints a yearbook batch alone in 6 hours, while Press B finishes the same batch alone in t hours. Running together, both presses finish in 2.4 hours. Which model finds t, and what is Press B's solo time?",
      choices: [
        "(6 + t) / 2 = 2.4, giving t = 1.2 hours",
        "6 + t = 2.4, giving t = 3.6 hours",
        "1/6 + 1/t = 1/2.4, giving t = 4 hours",
      ],
      correct: 2,
    },
    show: {
      prompt:
        "A survey drone battery starts at 96 watt-hours, uses 14 watt-hours per mile of flight, and must retain at least 19 watt-hours for a safe landing. Build an inequality for flight distance d in miles and determine the maximum safe distance.",
      choices: [
        "96 - 14d ≥ 19, giving d ≤ 5.5 miles",
        "96 - 14d ≤ 19, giving d ≥ 5.5 miles",
        "96 + 14d ≥ 19, giving d ≤ 8.2 miles",
      ],
      correct: 0,
      rubric: {
        what: "formulating and solving one-variable equations and inequalities from real-world contexts",
        notYet:
          "Attaches the variable to the fixed constant, reverses the inequality direction, or adds times instead of rates.",
        partly:
          "Writes a structurally sound equation yet slips on unit alignment, rounding direction, or solving the resulting steps.",
        yes: "Defines a clear unknown, builds an exact linear, quadratic, or rational model, and solves accurately with contextual units.",
      },
    },
  },

  "ccss.math.hsa.ced.a.2": {
    materials:
      "labeled coordinate plane grids, scale-selection cards, intercept organizer mats, and graphing tools",
    teach:
      "A two-variable equation captures how one changing quantity responds to another and displays that entire relationship as a graph on labeled axes. Slope-intercept form y = mx + b fits rate-and-starting-value contexts, while standard form Ax + By = C suits shared-resource budgets whose x- and y-intercepts immediately set the first-quadrant boundaries. Selecting clean axis labels, units, and tick scales guarantees that intercepts, slopes, and endpoints appear accurately without crowding or clipping.",
    guided: {
      prompt:
        "A water reservoir begins with 4,800 cubic meters and drains steadily at 320 cubic meters per hour. Which equation models remaining volume V (vertical axis) after t hours (horizontal axis), and what are its axis intercepts?",
      choices: [
        "V = 320t - 4800, with intercepts (0, -4800) and (15, 0)",
        "V = 4800 - 320t, with intercepts (0, 4800) and (15, 0)",
        "V = 4800 - 320t, with intercepts (0, 320) and (4800, 0)",
      ],
      correct: 1,
      hint: "Start at 4,800 and subtract 320t; set t = 0 for the V-intercept and V = 0 for the t-intercept.",
    },
    practice: {
      prompt:
        "An event coordinator spends exactly $900 on x banquet tables ($45 each) and y lighting stands ($75 each). Which standard-form equation and axis window display every nonnegative combination?",
      choices: [
        "45x + 75y = 900, plotted on 0 ≤ x ≤ 20 and 0 ≤ y ≤ 12",
        "75x + 45y = 900, plotted on 0 ≤ x ≤ 12 and 0 ≤ y ≤ 20",
        "45x - 75y = 900, plotted on 0 ≤ x ≤ 25 and 0 ≤ y ≤ 15",
      ],
      correct: 0,
    },
    sort: {
      prompt:
        "Link each two-variable context to its equation and corresponding coordinate-axis setup.",
      pairs: [
        ["Distance d (km) driven at 85 km/h over t hours", "d = 85t (horizontal t, vertical d)"],
        ["Rectangle perimeter 50 m with width w and length L", "2w + 2L = 50 (intercepts at 25)"],
        ["Height h (m) of a launched flare after t seconds", "h = -4.9t^2 + 24t + 2"],
        ["Battery charge C (%) dropping 4% per hour from 100%", "C = 100 - 4h (0 ≤ h ≤ 25)"],
      ],
    },
    check: {
      prompt:
        "A bike rental charges a $12 helmet fee plus $8 per hour h for total cost F. On axes scaled 0 ≤ h ≤ 10 horizontally and 0 ≤ F ≤ 100 vertically, which equation and coordinate pair belong on the graph?",
      choices: [
        "F = 8 + 12h, passing through (7, 92)",
        "F = 12 + 8h, passing through (68, 7)",
        "F = 12 + 8h, passing through (7, 68)",
      ],
      correct: 2,
    },
    reteach:
      "Identify the independent variable (horizontal axis) and dependent variable (vertical axis) first, along with both units. Next, calculate the boundary intercepts by setting each variable to zero in turn. Pick tick spacing that comfortably covers zero through each intercept so the entire meaningful segment fits inside the grid.",
    transfer: {
      setting: "In a renewable-energy microgrid control room",
      prompt:
        "A school mounts s compact solar panels (300 W each) and b bifacial panels (450 W each) to achieve an exact 9,000-watt total rating. Which equation models (s, b), and what do its axis intercepts represent?",
      choices: [
        "300s + 450b = 9000; intercepts show 20 compact alone or 30 bifacial alone",
        "300s + 450b = 9000; intercepts show 30 compact alone or 20 bifacial alone",
        "450s + 300b = 9000; intercepts show 30 compact alone or 20 bifacial alone",
      ],
      correct: 1,
    },
    show: {
      prompt:
        "A ceramic kiln warms from 22°C at a steady rate of 145°C per hour until reaching its peak firing temperature of 892°C. Write the two-variable equation for temperature T after h hours and select appropriate labeled axis ranges.",
      choices: [
        "T = 145 + 22h, labeled on 0 ≤ h ≤ 40 and 0 ≤ T ≤ 900",
        "T = 22 + 145h, labeled on 0 ≤ h ≤ 10 and 0 ≤ T ≤ 500",
        "T = 22 + 145h, labeled on 0 ≤ h ≤ 6 and 0 ≤ T ≤ 900",
      ],
      correct: 2,
      rubric: {
        what: "creating two-variable equations and choosing labeled coordinate axes, intercepts, and scales",
        notYet:
          "Reverses independent and dependent coordinates, swaps rate with starting value, or picks axis windows that clip endpoints.",
        partly:
          "Writes the two-variable equation accurately yet mislabels an intercept or selects an ill-fitting axis scale.",
        yes: "Builds exact two-variable models, computes and interprets both intercepts, and sets well-proportioned labeled axes.",
      },
    },
  },

  "ccss.math.hsa.ced.a.3": {
    materials:
      "constraint checklist cards, feasible-region grids, contextual domain strips, and graphing calculators",
    teach:
      "An algebraic solution is only usable when it satisfies every constraint in the real situation. Explicit constraints come directly from budgets, capacity limits, minimum quotas, or physical bounds, while implicit constraints rule out negative measurements or fractional counts for indivisible items like buses, crates, or people. Testing a candidate solution means verifying ALL inequalities simultaneously—satisfying one condition while violating another makes the answer non-viable.",
    guided: {
      prompt:
        "A drama club books x buses (48 seats each) and y vans (12 seats each) to carry at least 180 students using at most 6 vehicles. Is the plan (3, 2) viable?",
      choices: [
        "Viable, because 5 total vehicles stays under the 6-vehicle limit",
        "Viable, because 3 buses and 2 vans supply exactly 192 seats",
        "Not viable, because 168 seats falls below the 180-student minimum",
      ],
      correct: 2,
      hint: "Check both conditions: total vehicles 3 + 2 ≤ 6 AND total seats 48(3) + 12(2) ≥ 180.",
    },
    practice: {
      prompt:
        "A rancher encloses a pasture satisfying w(30 - w) = 216, where an existing barn restricts width w to at most 15 meters. Algebra produces w = 12 and w = 18. Which conclusion is valid?",
      choices: [
        "Both w = 12 and w = 18 are viable because both solve the equation",
        "Only w = 12 is viable because w = 18 exceeds the 15-meter barn limit",
        "Neither value is viable because 12 × 18 differs from 216",
      ],
      correct: 1,
    },
    sort: {
      prompt:
        "Classify each candidate mathematical answer by whether it remains feasible in context.",
      pairs: [
        ["Time t = -1.5 s from projectile equation h(t) = 0", "Non-viable: negative elapsed time"],
        ["Order n = 4.6 laptops under a fixed budget", "Non-viable: fractional indivisible unit"],
        ["Blend 6 L of A and 4 L of B inside a 12 L tank", "Viable: meets capacity and nonnegativity"],
        ["Schedule 9 tutors when contract caps staff at 7", "Non-viable: exceeds staffing ceiling"],
      ],
    },
    check: {
      prompt:
        "A bakery produces c cakes ($24 cost, 2 oven hours) and p pies ($10 cost, 1 oven hour) within a $200 budget and 16 oven hours. Which production plan (c, p) satisfies every constraint?",
      choices: [
        "(5, 6), costing $180 and using 16 oven hours",
        "(7, 3), costing $198 and using 17 oven hours",
        "(6, 6), costing $204 and using 18 oven hours",
      ],
      correct: 0,
    },
    reteach:
      "Write every constraint—explicit and implicit—as a numbered checklist: budget cap, capacity floor, nonnegativity (x ≥ 0, y ≥ 0), and integer-only counts. Check a candidate against every single row on that list. One 'no' eliminates the candidate even if every other row reads 'yes'.",
    transfer: {
      setting: "In a community blood-drive logistics desk",
      prompt:
        "A mobile clinic books a whole-blood appointments (15 min each) and b platelet appointments (60 min each) within 480 total chair-minutes, aiming for at least 14 appointments. Which schedule (a, b) is viable?",
      choices: [
        "(12, 5), yielding 17 appointments in 480 chair-minutes",
        "(8, 7), yielding 15 appointments in 540 chair-minutes",
        "(6, 6), yielding 12 appointments in 450 chair-minutes",
      ],
      correct: 0,
    },
    show: {
      prompt:
        "A warehouse freight model requires 18x + 25y ≤ 450 (weight in kg) and x + y ≥ 18 (minimum crates) with nonnegative integer crates. Among (10, 11), (10, 7), and (12, 8), which plan is viable and why?",
      choices: [
        "(10, 11), because 21 crates meets the minimum crate count",
        "(10, 7), because 355 kg stays well under the 450 kg limit",
        "(12, 8), because 20 crates meets the minimum and 416 kg fits the cap",
      ],
      correct: 2,
      rubric: {
        what: "modeling constraints with inequalities and judging whether candidate solutions are viable in context",
        notYet:
          "Checks only one inequality in a multi-constraint system or accepts negative or fractional counts for discrete items.",
        partly:
          "Evaluates arithmetic constraints accurately yet overlooks an implicit domain restriction or stops after verifying one limit.",
        yes: "Represents every explicit and implicit constraint accurately and verifies all conditions before certifying a solution as viable.",
      },
    },
  },

  "ccss.math.hsa.ced.a.4": {
    materials:
      "literal-formula transformation cards, inverse-operation ladders, science formula sheets, and dry-erase boards",
    teach:
      "Rearranging a literal formula isolates a chosen variable while preserving the exact same mathematical relationship. Apply inverse operations in reverse order of evaluation: clear fractions or outer factors first, undo additions or subtractions, isolate the target term, and apply square roots when solving for a squared positive quantity. Whenever the target variable appears in more than one term, gather those terms on one side and factor the target out once before dividing.",
    guided: {
      prompt:
        "Rearrange the trapezoid area formula A = (1/2)h(b_1 + b_2) to isolate the base b_1 (assuming h > 0).",
      choices: [
        "b_1 = (2A - b_2) / h",
        "b_1 = (2A / h) - b_2",
        "b_1 = (A / (2h)) - b_2",
      ],
      correct: 1,
      hint: "Multiply both sides by 2, divide by h to free (b_1 + b_2), and then subtract b_2.",
    },
    practice: {
      prompt:
        "Rearrange the kinetic-energy formula K = (1/2)mv^2 to express positive speed v in terms of K and m (m > 0, K ≥ 0).",
      choices: [
        "v = sqrt(K / (2m))",
        "v = 2 · sqrt(K / m)",
        "v = sqrt(2K / m)",
      ],
      correct: 2,
    },
    sort: {
      prompt:
        "Match each science or geometry formula to the equivalent equation isolating its target letter.",
      pairs: [
        ["P = 2L + 2W, solve for W", "W = (P - 2L) / 2"],
        ["F = (9/5)C + 32, solve for C", "C = (5/9)(F - 32)"],
        ["V = πr^2h, solve for r (r > 0)", "r = sqrt(V / (πh))"],
        ["I = Prt, solve for r", "r = I / (Pt)"],
      ],
    },
    check: {
      prompt:
        "Rearrange the thin-lens optics equation 1/f = 1/u + 1/v to isolate focal length f (assuming u + v ≠ 0).",
      choices: [
        "f = (uv) / (u + v)",
        "f = u + v",
        "f = (u + v) / (uv)",
      ],
      correct: 0,
    },
    reteach:
      "When a literal equation looks crowded, circle the single variable you want alone and treat every other letter like an ordinary constant. To check your rearranged formula, pick simple test numbers (for instance u = 6, v = 3 gives 1/f = 1/6 + 1/3 = 1/2, so f = 2) and confirm that your new formula produces the exact same number.",
    transfer: {
      setting: "In a civil hydrology testing station",
      prompt:
        "Hydrologists model groundwater discharge with Q = kA(h_1 - h_2) / L and need to compute upstream head h_1 directly. Which rearrangement isolates h_1?",
      choices: [
        "h_1 = (QL / (kA)) + h_2",
        "h_1 = (QL + h_2) / (kA)",
        "h_1 = (kA / (QL)) + h_2",
      ],
      correct: 0,
    },
    show: {
      prompt:
        "Isolate height h in cylinder surface area S = 2πr^2 + 2πrh, and isolate x in y = (3x - 4) / (x + 2) (for y ≠ 3).",
      choices: [
        "h = S / (2πr) - 2πr, and x = (2y - 4) / (3 - y)",
        "h = (S - 2πr^2) / (2πr), and x = (2y + 4) / (3 - y)",
        "h = (S - 2πr^2) / (2πr), and x = (4 - 2y) / (3 + y)",
      ],
      correct: 1,
      rubric: {
        what: "rearranging multi-variable formulas to isolate a designated quantity of interest",
        notYet:
          "Inverts individual fraction terms separately, divides only one term by a coefficient, or leaves the target letter on both sides.",
        partly:
          "Isolates single-occurrence variables accurately yet gets stuck when factoring out a target that appears twice.",
        yes: "Applies inverse operations and factoring cleanly to isolate any target variable and checks equivalence with test values.",
      },
    },
  },

  // =========================================================================
  // REASONING WITH EQUATIONS AND INEQUALITIES (HSA-REI — 12 skills)
  // =========================================================================

  "ccss.math.hsa.rei.a.1": {
    materials:
      "two-column algebraic proof strips, equality-property cards, error-audit sheets, and dry-erase boards",
    teach:
      "Solving an equation constructs a logical chain of equivalent equations sharing the exact same solution set. Each transformation rests on a specific justification: the Distributive Property expands products, Combining Like Terms simplifies one side, and the Addition, Subtraction, Multiplication (by a nonzero constant), and Division (by a nonzero constant) Properties of Equality preserve truth across both sides. Dividing by a variable expression that can equal zero is not reversible and can erase valid solutions.",
    guided: {
      prompt:
        "Review the two steps transforming 3(2x - 5) = 21 into 6x - 15 = 21 and then into 6x = 36. Which pair of properties justifies these two transitions in order?",
      choices: [
        "Associative Property of Multiplication, then Division Property of Equality",
        "Distributive Property, then Subtraction Property of Equality",
        "Distributive Property, then Addition Property of Equality",
      ],
      correct: 2,
      hint: "First 3 multiplies both terms inside parentheses; next, 15 is added to each side.",
    },
    practice: {
      prompt:
        "A student solves x^2 = 5x by dividing both sides by x to conclude x = 5. Why does this step alter the solution set?",
      choices: [
        "Dividing by x assumes x ≠ 0 and discards the valid root x = 0",
        "Dividing by x reduces the right side from degree two to degree zero",
        "Dividing by x introduces an extraneous negative root at x = -5",
      ],
      correct: 0,
    },
    sort: {
      prompt:
        "Connect each equation-solving transition to the algebraic property that justifies it.",
      pairs: [
        ["4(x + 3) = 20 → 4x + 12 = 20", "Distributive Property"],
        ["4x + 12 = 20 → 4x = 8", "Subtraction Property of Equality"],
        ["(x / 5) = 9 → x = 45", "Multiplication Property of Equality"],
        ["7x - 2x + 1 = 16 → 5x + 1 = 16", "Combining Like Terms"],
      ],
    },
    check: {
      prompt:
        "To solve (2/3)(x - 6) + 4 = 10, Maya subtracts 4 to get (2/3)(x - 6) = 6, then multiplies both sides by 3/2 to reach x - 6 = 9. Why is her second step guaranteed to preserve every solution?",
      choices: [
        "Because 3/2 exceeds 1, raising the right-hand constant cleanly",
        "Because multiplying both sides by nonzero 3/2 is completely reversible",
        "Because clearing parentheses always removes all rational terms",
      ],
      correct: 1,
    },
    reteach:
      "Apply the reversibility test at every step: can you undo your move for every possible real number x? Adding 15 is undone by subtracting 15, and multiplying by 3/2 is undone by multiplying by 2/3. By contrast, dividing by (x - 4) cannot be undone if x = 4, so factor and use the Zero Product Property instead.",
    transfer: {
      setting: "In a symbolic-proof grader audit",
      prompt:
        "An automated proof trace displays: Line 1: 5(x - 2) = 3x + 8; Line 2: 5x - 10 = 3x + 8; Line 3: 2x - 10 = 8; Line 4: 2x = 18; Line 5: x = 9. Which property justifies moving from Line 2 to Line 3?",
      choices: [
        "Addition Property of Equality applied to 10",
        "Subtraction Property of Equality applied to 3x",
        "Division Property of Equality applied to 2",
      ],
      correct: 1,
    },
    show: {
      prompt:
        "Examine the sequence: (1) (x - 4)(x + 1) = 3(x - 4) → (2) x + 1 = 3 → (3) x = 2. Identify the flaw in the reasoning and give the complete solution set.",
      choices: [
        "Dividing by (x - 4) lost x = 4; complete solution set is {2, 4}",
        "Step 2 subtracted 3 incorrectly; complete solution set is {2, -4}",
        "Step 1 cannot be factored; complete solution set is {2} only",
      ],
      correct: 0,
      rubric: {
        what: "justifying equation-solving steps using algebraic properties and identifying non-reversible moves",
        notYet:
          "Performs numeric steps without naming valid properties or divides by variable expressions without noticing lost roots.",
        partly:
          "Names standard equality properties correctly yet overlooks why variable division breaks equivalence.",
        yes: "Justifies each transformation with precise properties of equality and detects non-reversible operations that drop solutions.",
      },
    },
  },

  "ccss.math.hsa.rei.a.2": {
    materials:
      "extraneous-root audit checklists, domain-restriction strips, radical-isolation cards, and calculators",
    teach:
      "Solving rational equations by multiplying by a variable LCD and solving radical equations by squaring both sides are one-way steps that can create extraneous solutions—numbers that satisfy the transformed polynomial equation yet fail the original equation. In rational equations, exclude any root that zeroes out an original denominator. In square-root equations, isolate the radical before squaring, then substitute every candidate into the very first equation to verify that the principal (nonnegative) root matches.",
    guided: {
      prompt:
        "Solve sqrt(2x + 7) = x + 2 by squaring both sides, then check each candidate in the original equation.",
      choices: [
        "x = 1 is valid; x = -3 is extraneous",
        "Both x = 1 and x = -3 are valid solutions",
        "x = -3 is valid; x = 1 is extraneous",
      ],
      correct: 0,
      hint: "Solving 2x + 7 = (x + 2)^2 yields x = 1 and x = -3; plug both into sqrt(2x + 7) = x + 2 and check signs.",
    },
    practice: {
      prompt:
        "Determine the true solution set of the rational equation x / (x - 3) = 3 / (x - 3) + 2.",
      choices: [
        "x = 3 is the unique valid solution",
        "No solution, because x = 3 makes the denominator zero",
        "Both x = 3 and x = 2 satisfy the equation",
      ],
      correct: 1,
    },
    sort: {
      prompt:
        "Judge each proposed root after substituting it back into the original radical or rational equation.",
      pairs: [
        ["sqrt(x + 5) = x - 1; test x = 4", "Valid solution (3 = 3)"],
        ["sqrt(x + 5) = x - 1; test x = -1", "Extraneous (2 ≠ -2)"],
        ["4 / (x - 2) = x / (x - 2); test x = 2", "Extraneous (zero denominator)"],
        ["1/x + 1/6 = 1/2; test x = 3", "Valid solution (1/3 + 1/6 = 1/2)"],
      ],
    },
    check: {
      prompt:
        "Find the valid solutions to both sqrt(3x - 2) - 4 = 0 and 2 / (x + 1) = 5 / (x + 4).",
      choices: [
        "x = 2 for the radical equation, and x = 1 for the rational equation",
        "x = 6 for the radical equation, and x = -1 for the rational equation",
        "x = 6 for the radical equation, and x = 1 for the rational equation",
      ],
      correct: 2,
    },
    reteach:
      "Never test your candidate roots in a squared or fraction-cleared line—those lines are exactly where extraneous values sneak in. Always plug back into the untouched original equation, remembering two ironclad rules: denominators can never equal 0, and principal square roots sqrt(u) are always ≥ 0.",
    transfer: {
      setting: "In a marine navigation radar station",
      prompt:
        "A radar line-of-sight condition reduces to sqrt(5h + 16) = h + 2 for antenna height parameter h. Which candidate value(s) truly satisfy this equation?",
      choices: [
        "Only h = 4, because h = -3 produces 1 ≠ -1",
        "Both h = 4 and h = -3 satisfy the original equation",
        "Only h = -3, because h = 4 yields a negative radicand",
      ],
      correct: 0,
    },
    show: {
      prompt:
        "Solve x^2 / (x - 5) = 25 / (x - 5) + 4 by clearing the denominator and checking every resulting root in the original equation.",
      choices: [
        "Both x = 5 and x = -1 are valid solutions",
        "No solution, because both roots zero out the denominator",
        "x = -1 is valid, while x = 5 is extraneous",
      ],
      correct: 2,
      rubric: {
        what: "solving simple rational and radical equations and rejecting extraneous solutions through original-equation verification",
        notYet:
          "Squares binomials term-by-term without cross-terms or accepts roots that create zero denominators or negative principal roots.",
        partly:
          "Solves the resulting polynomial equation accurately yet stops before checking candidates against the original equation.",
        yes: "Isolates radicals or clears LCDs cleanly, solves the derived equation, and verifies every candidate in the original equation.",
      },
    },
  },

  "ccss.math.hsa.rei.b.3": {
    materials:
      "parameterized equation cards, inequality sign-flip strips, case-split organizers, and dry-erase boards",
    teach:
      "Solving one-variable linear equations and inequalities with literal coefficients—such as ax + b = cx + d or kx - q ≤ r—follows the same isolation strategy as numeric equations, paired with two essential checks. First, before dividing by a literal coefficient like (a - c), state the restriction a ≠ c and note that a = c leads either to an identity (infinitely many solutions) or a contradiction (no solution). Second, in any inequality, dividing by a negative parameter reverses the inequality symbol.",
    guided: {
      prompt:
        "Solve ax + 5 = 2x + b for x in terms of a and b, noting the condition needed to divide.",
      choices: [
        "x = (b + 5) / (a + 2), provided a ≠ -2",
        "x = (b - 5) / (a - 2), provided a ≠ 2",
        "x = (5 - b) / (a - 2), provided a ≠ 2",
      ],
      correct: 1,
      hint: "Collect x terms on the left as (a - 2)x = b - 5, then divide by (a - 2) while guarding against zero.",
    },
    practice: {
      prompt:
        "Solve the parameterized inequality kx - 7 ≤ 11 for x under the condition that parameter k is negative (k < 0).",
      choices: [
        "x ≤ 18 / k",
        "x ≥ 4 / k",
        "x ≥ 18 / k",
      ],
      correct: 2,
    },
    sort: {
      prompt:
        "Sort each parameterized linear statement by how its coefficient affects the solution set.",
      pairs: [
        ["mx + 4 = 3x + 4 when m = 3", "Infinitely many solutions (identity)"],
        ["mx + 4 = 3x + 9 when m = 3", "No solution (contradiction 4 = 9)"],
        ["px > 12 when p < 0", "x < 12 / p (inequality reverses)"],
        ["px > 12 when p > 0", "x > 12 / p (inequality stays)"],
      ],
    },
    check: {
      prompt:
        "Solve the literal linear equation 3(x - c) = 5x + d for x.",
      choices: [
        "x = (-3c - d) / 2",
        "x = (3c + d) / 2",
        "x = (d - 3c) / 2",
      ],
      correct: 0,
    },
    reteach:
      "When a literal sign feels uncertain, test your steps with a concrete number first: plug k = -2 into kx - 7 ≤ 11 to see -2x ≤ 18 become x ≥ -9 = 18 / (-2). Notice the inequality flips because k itself is negative even though no minus sign sits in front of the letter k.",
    transfer: {
      setting: "In a thermal sensor calibration lab",
      prompt:
        "A heat alarm triggers whenever mT + b > L for temperature T and setpoints b, L. Compare the threshold solution for T when sensor slope m > 0 versus when a redesigned sensor has negative slope m < 0.",
      choices: [
        "T > (L + b) / m when m > 0, and T > (L + b) / m when m < 0",
        "T > (L - b) / m when m > 0, and T < (L - b) / m when m < 0",
        "T < (L - b) / m when m > 0, and T > (L - b) / m when m < 0",
      ],
      correct: 1,
    },
    show: {
      prompt:
        "Solve (a - 4)x + 6 = 2b for x when a ≠ 4, and explain what happens to the solution set if a = 4 and b = 5.",
      choices: [
        "x = (2b - 6) / (a - 4) for a ≠ 4; at a = 4 and b = 5 there is no solution",
        "x = (2b + 6) / (a - 4) for a ≠ 4; at a = 4 and b = 5 there are infinitely many solutions",
        "x = (2b - 6) / (a - 4) for a ≠ 4; at a = 4 and b = 5 the unique root is x = 0",
      ],
      correct: 0,
      rubric: {
        what: "solving linear equations and inequalities with literal coefficients, sign reversals, and exceptional parameter values",
        notYet:
          "Keeps the inequality direction unchanged when dividing by a negative parameter or omits factoring x from multiple literal terms.",
        partly:
          "Isolates x algebraically yet overlooks the zero-denominator restriction or the special-case behavior when the coefficient vanishes.",
        yes: "Solves literal linear equations and inequalities cleanly, reverses inequality signs for negative parameters, and classifies exceptional cases.",
      },
    },
  },

  "ccss.math.hsa.rei.b.4a": {
    materials:
      "completing-the-square area tiles, quadratic-formula derivation strips, coefficient cards, and dry-erase boards",
    teach:
      "Completing the square transforms any quadratic x^2 + bx = c into a squared binomial (x + b/2)^2 = c + (b/2)^2 by adding half the linear coefficient squared to both sides. When the leading coefficient a is not 1, divide the entire equation by a first so the x^2 term has coefficient 1. Applying this exact algorithm to the general quadratic ax^2 + bx + c = 0 produces (x + b/(2a))^2 = (b^2 - 4ac) / (4a^2), whose square-root step directly yields the quadratic formula x = (-b ± sqrt(b^2 - 4ac)) / (2a).",
    guided: {
      prompt:
        "To complete the square on x^2 - 10x = 11, which constant is added to both sides, and what squared equation results?",
      choices: [
        "Add 100 to both sides to produce (x - 10)^2 = 111",
        "Add 25 to both sides to produce (x + 5)^2 = 36",
        "Add 25 to both sides to produce (x - 5)^2 = 36",
      ],
      correct: 2,
      hint: "Take half of -10 to get -5, square it to get 25, and add 25 to both 11 and the left side.",
    },
    practice: {
      prompt:
        "Transform 2x^2 + 12x - 5 = 0 into the completed-square form (x - p)^2 = q.",
      choices: [
        "(x + 6)^2 = 41",
        "(x + 3)^2 = 23/2",
        "(x + 3)^2 = 14",
      ],
      correct: 1,
    },
    sort: {
      prompt:
        "Pair each stage of completing the square on ax^2 + bx + c = 0 with its resulting equation.",
      pairs: [
        ["Stage 1: Divide by a and move constant", "x^2 + (b/a)x = -c/a"],
        ["Stage 2: Add half-coefficient squared to both sides", "x^2 + (b/a)x + b^2/(4a^2) = b^2/(4a^2) - c/a"],
        ["Stage 3: Factor left side and combine over 4a^2", "(x + b/(2a))^2 = (b^2 - 4ac) / (4a^2)"],
        ["Stage 4: Take ± square root and isolate x", "x = (-b ± sqrt(b^2 - 4ac)) / (2a)"],
      ],
    },
    check: {
      prompt:
        "Which equation accurately represents x^2 + 7x + 3 = 0 after completing the square?",
      choices: [
        "(x + 7/2)^2 = 37/4",
        "(x + 7/2)^2 = 61/4",
        "(x + 7)^2 = 46",
      ],
      correct: 0,
    },
    reteach:
      "Follow a fixed four-move recipe every time: (1) move the constant to the right side, (2) divide every term by the leading coefficient a, (3) add (half the new x-coefficient)^2 to BOTH sides, and (4) write the left side as (x + half)^2. Remembering step 2 prevents the most frequent completing-the-square error.",
    transfer: {
      setting: "In a parabolic satellite-dish design team",
      prompt:
        "An engineer centers a reflector cross-section by completing the square on 3x^2 - 18x + 15 = 0. Which equation shows the completed-square form (x - p)^2 = q?",
      choices: [
        "(x - 9)^2 = 66",
        "(x - 3)^2 = 14",
        "(x - 3)^2 = 4",
      ],
      correct: 2,
    },
    show: {
      prompt:
        "Inside the derivation of the quadratic formula from ax^2 + bx + c = 0, why does -c/a + b^2/(4a^2) simplify to (b^2 - 4ac) / (4a^2)?",
      choices: [
        "Multiplying -c/a by 4/4 yields -4c/(4a^2) before combining numerators",
        "Multiplying -c/a by 4a/(4a) builds the common denominator 4a^2",
        "Factoring 4a out of b^2 cancels the denominator directly to 2a",
      ],
      correct: 1,
      rubric: {
        what: "completing the square to transform quadratics into (x - p)^2 = q and deriving the quadratic formula",
        notYet:
          "Adds b^2 instead of (b/2)^2, forgets to add the constant to both sides, or skips dividing by a ≠ 1 first.",
        partly:
          "Completes the square cleanly for monic quadratics with even b yet slips on odd fractions or non-monic leading coefficients.",
        yes: "Executes completing the square accurately for any leading coefficient and explains every algebraic step deriving the quadratic formula.",
      },
    },
  },

  "ccss.math.hsa.rei.b.4b.roots": {
    materials:
      "square-root isolation strips, real-root count cards, simplified-radical cards, and calculators",
    teach:
      "When a quadratic equation features a single squared binomial such as a(x - h)^2 + c = d, working backward directly with square roots is cleaner than expanding and factoring. Isolate the squared package completely first to reach (x - h)^2 = k. If k > 0, take BOTH positive and negative roots (± sqrt(k)) to capture both real solutions; if k = 0, there is one repeated real root x = h; if k < 0, no real number squares to a negative value, so the equation has no real solutions.",
    guided: {
      prompt:
        "Find every real solution to the squared equation (x - 4)^2 = 49.",
      choices: [
        "x = 11 and x = -3",
        "x = 11 only",
        "x = 3 and x = -11",
      ],
      correct: 0,
      hint: "Both +7 and -7 square to 49, so solve x - 4 = 7 and x - 4 = -7 separately.",
    },
    practice: {
      prompt:
        "Solve 3(x + 2)^2 - 15 = 60 for all real values of x.",
      choices: [
        "x = 7 and x = -3",
        "x = 23 and x = -27",
        "x = 3 and x = -7",
      ],
      correct: 2,
    },
    sort: {
      prompt:
        "Connect each squared equation to the count and exact values of its real solutions.",
      pairs: [
        ["(x + 5)^2 = 16", "Two real solutions: x = -1 and x = -9"],
        ["4(x - 3)^2 = 0", "One real solution: x = 3"],
        ["(x - 1)^2 + 9 = 0", "No real solutions"],
        ["2(x - 6)^2 = 36", "Two real solutions: x = 6 ± 3√2"],
      ],
    },
    check: {
      prompt:
        "Determine the exact real solutions of 2(x - 5)^2 - 14 = 10 in simplified radical form.",
      choices: [
        "x = 5 ± 6",
        "x = 5 ± 2√3",
        "x = -5 ± 2√3",
      ],
      correct: 1,
    },
    reteach:
      "Peel off outer operations before taking a square root: add or subtract the loose constant first, then divide by the multiplier in front of the parentheses. As soon as you apply the square root to a positive number, split your work into two side-by-side linear equations (+ branch and - branch) so neither solution disappears.",
    transfer: {
      setting: "In a civil bridge-cable tension check",
      prompt:
        "A parabolic arch height meets a 7-meter clearance beam where 25 - 0.5(x - 12)^2 = 7, with x measuring horizontal distance in meters. At which two positions does the arch cross 7 meters?",
      choices: [
        "x = 9 meters and x = 15 meters",
        "x = 18 meters only",
        "x = 6 meters and x = 18 meters",
      ],
      correct: 2,
    },
    show: {
      prompt:
        "Solve 5(2x - 3)^2 + 12 = 57 for all real values of x, and explain how the real solution count changes if 57 is lowered to 7.",
      choices: [
        "x = 0 and x = 3; lowering 57 to 7 leaves no real solutions",
        "x = 3 only; lowering 57 to 7 leaves one real solution at x = 1.5",
        "x = 0 and x = 6; lowering 57 to 7 creates two negative real solutions",
      ],
      correct: 0,
      rubric: {
        what: "solving quadratic equations directly via square roots and recognizing two, one, or zero real solutions",
        notYet:
          "Takes the square root before isolating the squared binomial or reports only the positive root branch.",
        partly:
          "Isolates the squared quantity and splits ± roots accurately yet slips when simplifying radicals or classifying negative right-hand sides.",
        yes: "Isolates squared expressions cleanly, solves both ± branches into exact values, and classifies 2, 1, or 0 real roots accurately.",
      },
    },
  },

  "ccss.math.hsa.rei.c.5": {
    materials:
      "system-equivalence proof cards, equation-combination strips, coordinate grids, and dry-erase boards",
    teach:
      "Elimination works because replacing one equation E1 in a linear system {E1, E2} with the linear combination E1 + k·E2—while keeping E2 intact—produces an equivalent system with the exact same solution set. Going forward, any pair (x, y) satisfying both E1 and E2 automatically satisfies E1 + k·E2 by the Addition and Multiplication Properties of Equality. Going backward, because E2 remains in the new system, subtracting k·E2 from (E1 + k·E2) recovers the original equation E1, proving no extra false solutions were introduced.",
    guided: {
      prompt:
        "From the system E1: 2x + 3y = 11 and E2: x - y = 3, we replace E1 with E1 + 3·E2 to obtain {5x = 20, x - y = 3}. Which algebraic operation recovers the original equation E1?",
      choices: [
        "Add 3·E2 again to 5x = 20 to restore 2x + 3y = 11",
        "Subtract 3·E2 from 5x = 20 to restore 2x + 3y = 11",
        "Divide 5x = 20 by 3 to restore 2x + 3y = 11",
      ],
      correct: 1,
      hint: "Undo adding 3·E2 by subtracting 3(x - y) = 3(3) from 5x = 20.",
    },
    practice: {
      prompt:
        "Why is it logically essential to keep the unchanged equation E2 after replacing E1 with E1 + k·E2?",
      choices: [
        "Keeping E2 ensures E1 stays recoverable and prevents extra solutions",
        "Keeping E2 guarantees both equations now share the exact same slope",
        "Keeping E2 eliminates the need to work with negative coefficients",
      ],
      correct: 0,
    },
    sort: {
      prompt:
        "Evaluate each system transformation by whether the original equations stay recoverable.",
      pairs: [
        ["Replace E1 with E1 - 4·E2 while keeping E2", "Equivalent: reversible by adding 4·E2"],
        ["Multiply E2 by -2 while keeping E1", "Equivalent: reversible by dividing by -2"],
        ["Multiply E1 by 0 while keeping E2", "Not equivalent: erases E1 information"],
        ["Replace both E1 and E2 with E1 + E2 alone", "Not equivalent: collapses to one line"],
      ],
    },
    check: {
      prompt:
        "Suppose (x_0, y_0) satisfies both ax + by = c and dx + ey = f. Why must (x_0, y_0) also satisfy (a + kd)x + (b + ke)y = c + kf for any real constant k?",
      choices: [
        "Because scaling by k rotates the two lines until they become perpendicular",
        "Because linear equations always meet at a pair of integer coordinates",
        "Because adding a scaled true equation to another true equation remains true",
      ],
      correct: 2,
    },
    reteach:
      "Think of system equivalence as a round-trip proof. Direction 1 (original → new) guarantees you never lose a valid intersection point. Direction 2 (new → original, reversing the combination using the retained equation) guarantees you never sneak in an extra point that fails the original system.",
    transfer: {
      setting: "In an economics equilibrium model",
      prompt:
        "Supply 3p - q = 5 and demand p + 2q = 11 are transformed by replacing supply with (3p - q) - 3(p + 2q) = 5 - 3(11), giving {-7q = -28, p + 2q = 11}. What certifies the same equilibrium, and what is (p, q)?",
      choices: [
        "Multiplying -7q = -28 by 0 restores the supply line, giving (4, 3)",
        "Dropping p + 2q = 11 isolates a single equilibrium point at (3, 4)",
        "Adding 3(p + 2q = 11) back restores 3p - q = 5, giving (3, 4)",
      ],
      correct: 2,
    },
    show: {
      prompt:
        "Starting with E1: 4x + y = 14 and E2: 2x - 3y = 0, replacing E1 with 3·E1 + E2 yields {14x = 42, 2x - 3y = 0}. Which two-step inverse operation recovers E1 identically?",
      choices: [
        "Add E2 to 14x = 42 and multiply the result by 3",
        "Subtract E2 from 14x = 42 and divide the result by 3",
        "Subtract 3·E2 from 14x = 42 and divide the result by 14",
      ],
      correct: 1,
      rubric: {
        what: "proving that replacing one equation with a linear combination preserves a linear system's exact solution set",
        notYet:
          "Describes arithmetic mechanics without explaining reversibility or claims both original equations can be discarded.",
        partly:
          "Shows that original solutions satisfy the combined equation yet omits proving how to recover the replaced equation.",
        yes: "Demonstrates both forward preservation and backward recovery of the replaced equation to prove exact system equivalence.",
      },
    },
  },

  "ccss.math.hsa.rei.c.6": {
    materials:
      "linear-system strategy cards, substitution/elimination organizers, coordinate grids, and graphing calculators",
    teach:
      "A two-variable linear system can be solved exactly by substitution—ideal when one variable has coefficient 1 or -1—or by elimination, scaling one or both equations so a variable cancels cleanly. Graphing complements algebraic methods by giving visual estimates and revealing system structure immediately: intersecting lines have one unique solution, parallel lines with different intercepts have no solution, and overlapping identical lines have infinitely many solutions. Checking the ordered pair (x, y) in both original equations confirms accuracy.",
    guided: {
      prompt:
        "Solve the linear system 3x + 2y = 19 and x - y = 3 exactly.",
      choices: [
        "(5, 2)",
        "(2, 5)",
        "(6, 3)",
      ],
      correct: 0,
      hint: "Rewrite x - y = 3 as x = y + 3, substitute into 3x + 2y = 19, and solve for y first.",
    },
    practice: {
      prompt:
        "Use elimination to find the exact solution (x, y) of 4x - 3y = 17 and 2x + 5y = -11.",
      choices: [
        "(-2, -3)",
        "(2, 3)",
        "(2, -3)",
      ],
      correct: 2,
    },
    sort: {
      prompt:
        "Classify each linear system according to its geometric intersection and solution count.",
      pairs: [
        ["y = 2x + 5 and 2x - y = 1", "No solution (parallel lines)"],
        ["3x - 6y = 12 and x - 2y = 4", "Infinitely many solutions (same line)"],
        ["x + y = 9 and x - y = 1", "One unique solution at (5, 4)"],
        ["y = 0.5x + 1 and y = -x + 7", "One unique solution at (4, 3)"],
      ],
    },
    check: {
      prompt:
        "Two graphed models y = 1.4x + 2.1 and y = -0.6x + 8.5 cross at a decimal intersection. What are the exact coordinates of that intersection?",
      choices: [
        "(6.4, 4.7)",
        "(3.2, 6.58)",
        "(2.8, 6.8)",
      ],
      correct: 1,
    },
    reteach:
      "If elimination wipes out both variables simultaneously, inspect the constant equation left behind: a false statement such as 0 = 7 confirms parallel lines with no solution, while a true statement such as 0 = 0 confirms identical lines with infinitely many solutions. For decimal systems, set the y-expressions equal and double-check both outputs.",
    transfer: {
      setting: "In a university chemistry stockroom",
      prompt:
        "A technician blends x liters of 15% acid with y liters of 40% acid to make 20 liters of 25% acid, modeling the blend with x + y = 20 and 0.15x + 0.40y = 5. How many liters of each stock are needed?",
      choices: [
        "12 liters of 15% acid and 8 liters of 40% acid",
        "8 liters of 15% acid and 12 liters of 40% acid",
        "10 liters of 15% acid and 10 liters of 40% acid",
      ],
      correct: 0,
    },
    show: {
      prompt:
        "A theater sells adult passes (a) and student passes (s). Friday receipts satisfy 4a + 6s = 124, and Saturday receipts satisfy 5a + 3s = 110. Determine the exact price of each pass.",
      choices: [
        "Adult pass $14 and student pass $12",
        "Adult pass $16 and student pass $10",
        "Adult pass $18 and student pass $8",
      ],
      correct: 1,
      rubric: {
        what: "solving two-variable linear systems exactly by substitution or elimination and interpreting graphical intersections",
        notYet:
          "Solves for only one variable, scales only part of an equation during elimination, or swaps x and y coordinates.",
        partly:
          "Finds unique integer solutions accurately yet slips on sign distribution, decimal precision, or parallel/dependent cases.",
        yes: "Selects efficient algebraic or graphical strategies, finds exact (x, y) pairs, classifies special cases, and checks both equations.",
      },
    },
  },

  "ccss.math.hsa.rei.c.7": {
    materials:
      "parabola-line intersection grids, substitution step strips, discriminant cards, and graphing calculators",
    teach:
      "A line and a quadratic curve—such as a parabola or circle—intersect at 2, 1 (tangent), or 0 real points. To solve algebraically, isolate one variable in the linear equation, substitute it into the quadratic equation, and solve the resulting single-variable quadratic. Finally, plug every real root back into the linear equation to compute its paired second coordinate. The discriminant b^2 - 4ac of the combined quadratic immediately confirms whether the graphs cut twice, touch once, or miss completely.",
    guided: {
      prompt:
        "Find all ordered-pair intersections of the parabola y = x^2 - 4x + 5 and the line y = x + 1.",
      choices: [
        "(-1, 0) and (-4, -3)",
        "(1, 5) and (4, 2)",
        "(1, 2) and (4, 5)",
      ],
      correct: 2,
      hint: "Set x^2 - 4x + 5 = x + 1, collect terms to factor x^2 - 5x + 4 = 0, then find y for each x.",
    },
    practice: {
      prompt:
        "Solve the circle-and-line system x^2 + y^2 = 25 and y = x - 1 algebraically.",
      choices: [
        "(4, 3) and (-3, -4)",
        "(4, -3) and (-3, 4)",
        "(5, 4) and (-4, -5)",
      ],
      correct: 0,
    },
    sort: {
      prompt:
        "Link every line-and-curve system to the exact number and coordinates of its shared points.",
      pairs: [
        ["y = x^2 and y = 2x - 1", "1 tangent point at (1, 1)"],
        ["y = x^2 + 4 and y = 2x + 1", "0 real intersections (discriminant -8)"],
        ["y = x^2 - 2 and y = x", "2 intersections at (-1, -1) and (2, 2)"],
        ["x^2 + y^2 = 10 and y = 3", "2 intersections at (-1, 3) and (1, 3)"],
      ],
    },
    check: {
      prompt:
        "For which constant k is the line y = 4x + k tangent (sharing exactly one point) to the parabola y = x^2 + 6?",
      choices: [
        "k = 6",
        "k = 2",
        "k = -2",
      ],
      correct: 1,
    },
    reteach:
      "Always pair each x-solution with its own y-value using the linear equation right after factoring—never cross-pair an x from one root with a y from the other. Plug each complete point (x, y) into the quadratic equation as a final check so every coordinate sits on both curves.",
    transfer: {
      setting: "In a drone obstacle-avoidance simulation",
      prompt:
        "A drone's parabolic climb y = -x^2 + 6x + 2 meets a laser boundary along y = 2x + 5. At which coordinate pairs (x, y) does the trajectory cross the laser line?",
      choices: [
        "(1, 5) and (3, 9)",
        "(1, 7) and (3, 11)",
        "(-1, 3) and (-3, -1)",
      ],
      correct: 1,
    },
    show: {
      prompt:
        "Solve the system y = 2x^2 - 3x - 2 and y - x = 4, and state whether the line cuts across the parabola twice, touches it once, or misses it.",
      choices: [
        "Cuts across twice at (-1, 3) and (3, 7)",
        "Touches once at (1, 5) because the discriminant equals zero",
        "Misses the parabola completely with no real intersections",
      ],
      correct: 0,
      rubric: {
        what: "solving linear-quadratic systems algebraically and interpreting intersection counts graphically",
        notYet:
          "Reports x-values without matching y-coordinates or misreads the sign of terms when combining the two equations.",
        partly:
          "Solves the combined quadratic accurately yet mismatches a coordinate pair or omits the discriminant check for tangency.",
        yes: "Substitutes cleanly, solves for all real intersection pairs (x, y), and links the discriminant to 2, 1, or 0 shared points.",
      },
    },
  },

  "ccss.math.hsa.rei.c.8": {
    materials:
      "coefficient-matrix templates, aligned-variable grids, row-by-column cards, and dry-erase boards",
    teach:
      "Any standard-form linear system packages compactly into a single matrix equation A · X = B, where A holds the aligned variable coefficients, X is the column vector of unknowns such as [[x], [y]], and B is the column vector of right-hand constants. Before writing A, arrange every equation with all variables in the exact same left-hand order and constants alone on the right, inserting 0 for any missing variable and keeping every minus sign attached. Multiplying row i of A by column X reproduces equation i term for term.",
    guided: {
      prompt:
        "Package the linear system 3x - 4y = 10 and 5x + 2y = -1 into a single matrix equation A · X = B.",
      choices: [
        "[[3, 4], [5, 2]] · [[x], [y]] = [[10], [-1]]",
        "[[3, -4], [5, 2]] · [[x], [y]] = [[10], [-1]]",
        "[[3, 5], [-4, 2]] · [[x], [y]] = [[10], [-1]]",
      ],
      correct: 1,
      hint: "Row 1 reads left-to-right from the x and y coefficients of the first equation, keeping the minus sign on -4.",
    },
    practice: {
      prompt:
        "Rewrite y = 2x - 7 and 4x + 5 = 3y in standard ax + by = c order first, then choose the matching matrix equation A · X = B.",
      choices: [
        "[[2, -1], [4, -3]] · [[x], [y]] = [[7], [-5]]",
        "[[2, 1], [4, 3]] · [[x], [y]] = [[-7], [5]]",
        "[[1, 2], [4, -3]] · [[x], [y]] = [[-7], [-5]]",
      ],
      correct: 0,
    },
    sort: {
      prompt:
        "Connect each standard-form equation detail to its corresponding row or dimension in AX = B.",
      pairs: [
        ["Equation 6x - y = 9 (in x, y order)", "Row [6, -1] paired with constant 9"],
        ["Equation 4y - 7 = 0 (missing x term)", "Row [0, 4] paired with constant 7"],
        ["Equation x + 2z = 5 (in x, y, z order)", "Row [1, 0, 2] paired with constant 5"],
        ["Coefficient matrix A for 3 equations, 3 unknowns", "3 × 3 coefficient matrix"],
      ],
    },
    check: {
      prompt:
        "Which three-variable linear system corresponds to [[2, 0, -1], [1, 3, 4], [0, -5, 2]] · [[x], [y], [z]] = [[6], [11], [-3]]?",
      choices: [
        "2x + y - z = 6; x + 3y + 4z = 11; x - 5y + 2z = -3",
        "2x - y = 6; x + 3y + 4z = 11; -5x + 2y = -3",
        "2x - z = 6; x + 3y + 4z = 11; -5y + 2z = -3",
      ],
      correct: 2,
    },
    reteach:
      "Draw vertical column headers labeled x, y, z, and = Constant above your scratch paper before touching matrix brackets. Rewrite every equation underneath those headers, explicitly writing 0y or -1x wherever needed. Copying the numbers straight down into rows guarantees that A and B match the original system.",
    transfer: {
      setting: "In a nutrition formulation lab",
      prompt:
        "Three grain blends (x, y, z grams) satisfy 2x + y + 3z = 40 (protein), x + 4z = 25 (fiber), and 3x + 2y + z = 35 (iron). What is the second row of coefficient matrix A and its paired constant entry?",
      choices: [
        "[1, 0, 4] paired with constant entry 25",
        "[1, 4, 0] paired with constant entry 25",
        "[1, 1, 4] paired with constant entry 25",
      ],
      correct: 0,
    },
    show: {
      prompt:
        "Convert 5y - 2x = 12 and 3x = 7 - y into AX = B with variable vector [[x], [y]], and state the dimensions of A, X, and B.",
      choices: [
        "A = [[5, -2], [3, -1]], B = [[12], [7]]; dimensions 2×2, 2×1, 2×1",
        "A = [[-2, 5], [3, 1]], B = [[12], [7]]; dimensions 2×2, 2×1, 2×1",
        "A = [[-2, 5], [3, 1]], B = [[12], [-7]]; dimensions 2×2, 1×2, 1×2",
      ],
      correct: 1,
      rubric: {
        what: "representing multi-variable linear systems as single matrix equations AX = B with aligned columns and zero placeholders",
        notYet:
          "Copies coefficients in scrambled variable order, drops minus signs, or omits 0 entries for missing variables.",
        partly:
          "Translates pre-aligned systems into AX = B accurately yet slips when rearranging equations or setting column dimensions.",
        yes: "Standardizes variable order, inserts 0 placeholders accurately, builds exact AX = B equations, and reads systems back from matrices.",
      },
    },
  },

  "ccss.math.hsa.rei.c.9": {
    materials:
      "2×2 determinant and inverse reference cards, matrix multiplication grids, identity checkers, and calculators",
    teach:
      "When coefficient matrix A has an inverse A^(-1), multiplying both sides of AX = B on the left by A^(-1) solves the entire system in one step: X = A^(-1)B, because A^(-1)A equals the identity matrix I. For any 2 × 2 matrix A = [[a, b], [c, d]], compute its determinant det(A) = ad - bc first. Whenever det(A) ≠ 0, the inverse is A^(-1) = (1 / (ad - bc)) · [[d, -b], [-c, a]]—swapping the main diagonal, negating the off-diagonal, and dividing by the determinant. If det(A) = 0, no inverse exists.",
    guided: {
      prompt:
        "Find the determinant and inverse matrix A^(-1) for A = [[4, 3], [2, 2]].",
      choices: [
        "det(A) = 14, and A^(-1) = (1/14)[[2, -3], [-2, 4]]",
        "det(A) = 2, and A^(-1) = [[2, 1.5], [1, 1]]",
        "det(A) = 2, and A^(-1) = [[1, -1.5], [-1, 2]]",
      ],
      correct: 2,
      hint: "Compute det(A) = 4(2) - 3(2) = 2, swap 4 and 2, negate 3 and 2, and divide every entry by 2.",
    },
    practice: {
      prompt:
        "Compute the inverse of A = [[3, 2], [4, 3]] and use X = A^(-1)B to solve [[3, 2], [4, 3]] · [[x], [y]] = [[12], [17]].",
      choices: [
        "x = 3 and y = 2",
        "x = 2 and y = 3",
        "x = 4 and y = 0",
      ],
      correct: 1,
    },
    sort: {
      prompt:
        "Pair each 2×2 coefficient matrix with its determinant and invertibility result.",
      pairs: [
        ["A = [[5, 2], [2, 1]]", "det = 1; invertible"],
        ["A = [[6, 4], [3, 2]]", "det = 0; singular (no inverse)"],
        ["A = [[3, 1], [5, 2]]", "det = 1; A^(-1) = [[2, -1], [-5, 3]]"],
        ["A = [[2, -1], [4, 3]]", "det = 10; invertible"],
      ],
    },
    check: {
      prompt:
        "When solving a 2 × 2 matrix equation AX = B, why must you multiply as A^(-1) · B rather than B · A^(-1)?",
      choices: [
        "Matrix multiplication is non-commutative, and (2×1)(2×2) is undefined",
        "Multiplying on the right flips the sign of the matrix determinant",
        "Multiplying on the left forces every solution entry to be an integer",
      ],
      correct: 0,
    },
    reteach:
      "Before multiplying A^(-1) by B, run a quick sanity check: multiply A · A^(-1) to verify you get [[1, 0], [0, 1]]. If an off-diagonal entry is nonzero, check that you swapped a and d while only negating b and c. Keeping the scalar 1/det(A) outside until the final step avoids messy fractions mid-calculation.",
    transfer: {
      setting: "In a robotics kinematics controller",
      prompt:
        "Two actuator torque commands satisfy [[5, 3], [3, 2]] · [[u], [v]] = [[23], [14]]. Find A^(-1) and compute the exact command vector (u, v).",
      choices: [
        "u = 1 and v = 4",
        "u = 5 and v = -1",
        "u = 4 and v = 1",
      ],
      correct: 2,
    },
    show: {
      prompt:
        "Given A = [[4, 5], [2, 3]] and B = [[19], [11]], determine A^(-1) and solve AX = B for x and y.",
      choices: [
        "A^(-1) = (1/2)[[3, -5], [-2, 4]], yielding x = 1 and y = 3",
        "A^(-1) = (1/2)[[4, -5], [-2, 3]], yielding x = 1 and y = 3",
        "A^(-1) = (1/2)[[3, -5], [-2, 4]], yielding x = 2 and y = 6",
      ],
      correct: 0,
      rubric: {
        what: "computing 2×2 determinants and matrix inverses and solving AX = B via left-multiplication X = A^(-1)B",
        notYet:
          "Adds diagonal products instead of subtracting for the determinant, forgets to divide by det(A), or swaps the off-diagonal entries instead of the main diagonal.",
        partly:
          "Finds A^(-1) accurately yet slips during row-by-column multiplication with B or forgets to check det(A) ≠ 0.",
        yes: "Computes exact determinants and inverses, explains left-multiplication order, and recovers verified solutions via X = A^(-1)B.",
      },
    },
  },

  "ccss.math.hsa.rei.d.10": {
    materials:
      "coordinate-plane solution checkers, ordered-pair test tables, transparent curve overlays, and graphing calculators",
    teach:
      "The graph of any two-variable equation in x and y is the geometric portrait of its complete solution set. A coordinate pair (x_0, y_0) lies on the plotted curve if and only if substituting x = x_0 and y = y_0 makes the equation true; every point off the curve makes it false. This principle holds equally for lines, parabolas, circles, absolute-value graphs, and exponential curves—and wherever two curves intersect, that shared point solves both equations simultaneously.",
    guided: {
      prompt:
        "Which ordered pair belongs to the graph (solution set) of the equation 3x - 2y = 14?",
      choices: [
        "(6, 2), because 3(6) - 2(2) = 14",
        "(4, 1), because 3(4) - 2(1) = 14",
        "(2, 4), because 3(2) - 2(4) = 14",
      ],
      correct: 0,
      hint: "Substitute the first coordinate for x and the second coordinate for y to see which pair equals 14.",
    },
    practice: {
      prompt:
        "The graph of y = 2^x - 5 passes through the point (k, 11). What value of k makes (k, 11) part of the solution set?",
      choices: [
        "k = 8, because 2(8) - 5 = 11",
        "k = 3, because 2^3 - 5 = 11",
        "k = 4, because 2^4 - 5 = 11",
      ],
      correct: 2,
    },
    sort: {
      prompt:
        "Test each coordinate pair against its two-variable equation to decide whether it sits on the graph.",
      pairs: [
        ["y = x^2 - 3x; test (4, 4)", "On the graph (16 - 12 = 4)"],
        ["2x + 5y = 10; test (0, 2)", "On the graph (exact y-intercept)"],
        ["y = |x - 2| + 1; test (-1, 2)", "Off the graph (|-3| + 1 = 4 ≠ 2)"],
        ["x^2 + y^2 = 13; test (-2, 3)", "On the graph (4 + 9 = 13)"],
      ],
    },
    check: {
      prompt:
        "The plotted parabola y = ax^2 + 3 passes through the coordinate point (-2, 15). What value must parameter a have?",
      choices: [
        "a = -3",
        "a = 3",
        "a = 6",
      ],
      correct: 1,
    },
    reteach:
      "Always respect coordinate order (x, y) and wrap negative numbers in parentheses before raising to powers: for (-2, 15) in y = ax^2 + 3, substitute 15 = a(-2)^2 + 3 = 4a + 3, not -4a + 3. Whenever a point sits visually on a curve, its coordinates must satisfy the algebraic rule with zero discrepancy.",
    transfer: {
      setting: "In a computer-graphics collision engine",
      prompt:
        "A circular shield perimeter follows (x - 3)^2 + (y + 1)^2 = 25. Which coordinate point sits directly on the shield boundary?",
      choices: [
        "(5, 2), giving squared radius 13",
        "(7, 3), giving squared radius 32",
        "(6, 3), giving squared radius 25",
      ],
      correct: 2,
    },
    show: {
      prompt:
        "Explain what it means geometrically that (-3, 7) satisfies both y = -2x + 1 and y = x^2 - 2, and determine whether (2, -3) belongs to both graphs.",
      choices: [
        "(-3, 7) is an intersection point; (2, -3) lies only on the line",
        "(-3, 7) is a y-intercept; (2, -3) lies on both graphs",
        "(-3, 7) lies only on the parabola; (2, -3) is an intersection point",
      ],
      correct: 0,
      rubric: {
        what: "interpreting the graph of a two-variable equation as its exact solution set and testing coordinate membership",
        notYet:
          "Swaps x and y during substitution, miscomputes squares of negative numbers, or treats graph intersections as unrelated to equations.",
        partly:
          "Tests points accurately on linear equations yet slips on nonlinear curves or on solving for an unknown parameter from a point.",
        yes: "Tests points cleanly across linear, quadratic, circular, and exponential equations and links graph intersections to shared solutions.",
      },
    },
  },

  "ccss.math.hsa.rei.d.12": {
    materials:
      "shaded half-plane transparencies, solid-vs-dashed boundary cards, test-point tables, and graphing calculators",
    teach:
      "The solution set of a two-variable linear inequality forms an entire half-plane bounded by the line ax + by = c. Draw a solid boundary line for inclusive signs (≤, ≥) because boundary points satisfy the inequality, and a dashed line for strict signs (<, >) because boundary points are excluded. Test one point off the line—such as (0, 0) whenever the line misses the origin—and shade the side that produces a true statement. For a system of linear inequalities, the solution set is the overlapping region shaded by every inequality at once.",
    guided: {
      prompt:
        "To graph the linear inequality 2x - 3y > 6, what boundary style and shading side represent its solution set?",
      choices: [
        "Solid boundary line, shaded on the side containing (0, 0)",
        "Dashed boundary line, shaded on the side not containing (0, 0)",
        "Dashed boundary line, shaded on the side containing (0, 0)",
      ],
      correct: 1,
      hint: "Strict > calls for a dashed line; plug (0, 0) into 2x - 3y > 6 to see whether 0 > 6 is true or false.",
    },
    practice: {
      prompt:
        "Which coordinate point lies inside the solution region of the system y ≤ 2x + 1 and x + y > 4?",
      choices: [
        "(3, 5), which satisfies both inequalities",
        "(2, 2), which sits on the dashed line x + y = 4",
        "(1, 4), which lies above the solid line y = 2x + 1",
      ],
      correct: 0,
    },
    sort: {
      prompt:
        "Match each two-variable linear inequality feature to the boundary style and shading rule it requires.",
      pairs: [
        ["y ≥ -3x + 4", "Solid line; shade above because (0, 0) is false"],
        ["y < 0.5x - 2", "Dashed line; shade below because (0, 0) is false"],
        ["x + y ≤ 8", "Solid line; shade side containing (0, 0)"],
        ["Point lying on a dashed boundary", "Excluded from the solution set"],
      ],
    },
    check: {
      prompt:
        "A shaded half-plane lies strictly above a dashed boundary line passing through (0, 3) with slope -2. Which inequality produces this graph?",
      choices: [
        "y ≥ -2x + 3",
        "y < -2x + 3",
        "y > -2x + 3",
      ],
      correct: 2,
    },
    reteach:
      "Never rely on 'greater than means shade above' before isolating y—in 2x - 3y > 6, dividing by -3 flips the sign to y < (2/3)x - 2, which shades BELOW the line. Testing a single off-line point like (0, 0) in the original inequality eliminates sign-flip shading mistakes every single time.",
    transfer: {
      setting: "In an urban zoning review board",
      prompt:
        "A mixed-use parcel plans r retail shops and a apartments under r + a ≤ 40, a ≥ 2r, and r > 5. Which design pair (r, a) belongs to the intersection of all three half-planes?",
      choices: [
        "(5, 30), sitting right on the boundary r = 5",
        "(15, 25), utilizing all 40 combined units",
        "(10, 26), satisfying all three zoning inequalities",
      ],
      correct: 2,
    },
    show: {
      prompt:
        "Determine whether (4, 2) belongs to the solution region of the system 3x - 2y ≥ 8, x + 2y < 10, and y ≥ 1, and identify the boundary styles of the three lines.",
      choices: [
        "Excluded, because (4, 2) lands on the boundary of 3x - 2y ≥ 8",
        "Included, with solid lines for the ≥ inequalities and a dashed line for <",
        "Excluded, because x + 2y = 8 violates the strict inequality < 10",
      ],
      correct: 1,
      rubric: {
        what: "graphing linear inequalities as half-planes, distinguishing solid vs. dashed boundaries, and finding intersection regions",
        notYet:
          "Shades the opposite half-plane after dividing by a negative y-coefficient or treats dashed boundary points as included solutions.",
        partly:
          "Draws accurate boundary lines and shading for single inequalities yet slips on strict boundary membership inside a system.",
        yes: "Distinguishes solid and dashed boundaries cleanly, verifies half-plane shading with test points, and identifies multi-inequality overlap regions.",
      },
    },
  },

  // =========================================================================
  // SEEING STRUCTURE IN EXPRESSIONS (HSA-SSE — 6 skills)
  // =========================================================================

  "ccss.math.hsa.sse.a.1a": {
    materials:
      "annotated formula strips, unit-analysis cards, contextual-term organizers, and dry-erase boards",
    teach:
      "An algebraic expression modeling a real situation is built from distinct components whose units tell the story. Terms separated by plus or minus signs represent quantities with identical units that combine into a total, coefficients give unit rates or weights per single change in a variable, and constants capture fixed baseline amounts present when variables equal zero. Tracking units on every factor keeps fixed charges, rates, and subtotals cleanly separated.",
    guided: {
      prompt:
        "A botanical greenhouse models monthly operating cost with E = 185 + 0.14k + 12.50h, where k is kilowatt-hours consumed and h is technician service hours. What does the term 0.14k represent?",
      choices: [
        "The fixed monthly meter fee paid before using electricity",
        "The hourly dollar rate charged for technician service visits",
        "The total dollar cost of electricity for k kilowatt-hours",
      ],
      correct: 2,
      hint: "Multiply the unit rate ($0.14 per kilowatt-hour) by k kilowatt-hours to read the unit of the full product.",
    },
    practice: {
      prompt:
        "A launched flare's height in feet after t seconds is modeled by h(t) = -16t^2 + 64t + 12. What physical quantities do the coefficient 64 and the constant 12 represent?",
      choices: [
        "64 is launch height in feet; 12 is peak flight time in seconds",
        "64 is initial upward velocity in ft/s; 12 is launch height in feet",
        "64 is gravity acceleration; 12 is total landing distance in feet",
      ],
      correct: 1,
    },
    sort: {
      prompt:
        "Assign each component of C = 1.08(45n + 20) - 15 (ordering n lab kits with shipping, 8% tax, and rebate) to its pricing role.",
      pairs: [
        ["45n", "Pre-tax subtotal for n lab kits"],
        ["20", "Flat shipping fee added before tax"],
        ["1.08", "Multiplier applying 8% sales tax"],
        ["-15", "Post-tax rebate subtracted from total"],
      ],
    },
    check: {
      prompt:
        "An equipment loan balance after m monthly payments is approximated by B = 2400 - 115m. What does the coefficient -115 signify with units?",
      choices: [
        "A balance reduction of $115 per month",
        "An initial down payment of $115 at month zero",
        "The total number of months needed to clear $2,400",
      ],
      correct: 0,
    },
    reteach:
      "Write explicit units directly beneath each part of the formula—for instance, ($/kWh) · (kWh) = $. Every term added to or subtracted from total dollars must end up in dollars, whereas the coefficient standing alone carries the per-unit rate.",
    transfer: {
      setting: "In a solar-car endurance telemetry desk",
      prompt:
        "Net battery energy in watt-hours after driving d kilometers during t hours of daylight is N = 4200 + 85t - 32d. What does the coefficient -32 signify?",
      choices: [
        "The solar array harvests 32 watt-hours during each hour of daylight",
        "The vehicle consumes 32 watt-hours of energy per kilometer driven",
        "The battery begins the endurance trial with a 32 watt-hour deficit",
      ],
      correct: 1,
    },
    show: {
      prompt:
        "A regional aquifer holds V = 520 + 18r - 6.5w million liters after r rainy days and w weeks of municipal pumping. Interpret both the constant 520 and the complete term -6.5w.",
      choices: [
        "520 is weekly pump capacity; -6.5w is water lost per rainy day",
        "520 is net recharge rate; -6.5w is the total count of dry weeks",
        "520 is starting volume in million liters; -6.5w is volume pumped out over w weeks",
      ],
      correct: 2,
      rubric: {
        what: "interpreting terms, factors, coefficients, and constants of algebraic expressions in context with accurate units",
        notYet:
          "Confuses a per-unit coefficient with a full product term or omits the contextual units of quantities.",
        partly:
          "Interprets starting constants accurately yet blurs the distinction between a rate coefficient and a cumulative term.",
        yes: "Explains the exact contextual meaning and units of constants, coefficients, factors, and composite terms.",
      },
    },
  },

  "ccss.math.hsa.sse.a.1b": {
    materials:
      "chunk-highlighting frames, substitution-box cards, expression-structure templates, and dry-erase boards",
    teach:
      "Complicated expressions become easy to read when you group a composite sub-expression into a single mental entity rather than expanding every symbol. In A = P(1 + r/12)^(12t), viewing the entire power (1 + r/12)^(12t) as one cumulative growth multiplier immediately shows how total balance scales linearly with initial principal P. Similarly, recognizing that (3x - 5)^2 is a single nonnegative block immediately locates the exact minimum or maximum of a larger formula without calculus or expansion.",
    guided: {
      prompt:
        "In the monthly compound-interest formula A = P(1 + r/12)^(12t), what single quantity does the grouped factor (1 + r/12)^(12t) represent?",
      choices: [
        "The dollar amount of interest earned during the first month alone",
        "The cumulative growth multiplier applied to P after t years",
        "The total count of monthly compounding cycles elapsed in t years",
      ],
      correct: 1,
      hint: "Notice P is multiplied once by the entire expression (1 + r/12)^(12t) to produce the final balance A.",
    },
    practice: {
      prompt:
        "Without expanding, treat (3x - 5)^2 as a single nonnegative block to find the minimum possible value of M(x) = 4(3x - 5)^2 - 9 and the x-value where it occurs.",
      choices: [
        "Minimum value -9, achieved when x = 5/3",
        "Minimum value -9, achieved when x = 5",
        "Minimum value 4, achieved when x = -5/3",
      ],
      correct: 0,
    },
    sort: {
      prompt:
        "Identify the single conceptual quantity represented by each highlighted sub-expression.",
      pairs: [
        ["(1 - d) inside Price = L(1 - d)(1 + t)", "Fraction of list price kept after discount d"],
        ["(v_f - v_i) / t inside F = m · [(v_f - v_i) / t]", "Average acceleration of the object"],
        ["(x - 4)^2 inside H(x) = 30 - 2(x - 4)^2", "Nonnegative drop away from maximum 30"],
        ["1 / (1 + k) inside S = C · [1 / (1 + k)]", "Present-value discount factor"],
      ],
    },
    check: {
      prompt:
        "Consider T(x) = 180 / (2 + (x - 6)^2) over all real numbers x. Treating (x - 6)^2 as one nonnegative entity, what is the maximum possible value of T(x)?",
      choices: [
        "30",
        "180",
        "90",
      ],
      correct: 2,
    },
    reteach:
      "Draw a literal rectangle around the busy sub-expression and replace it with a single placeholder letter U. For T(x) = 180 / (2 + U) where U = (x - 6)^2 ≥ 0, making the denominator as small as possible means setting U = 0, which immediately produces 180 / 2 = 90.",
    transfer: {
      setting: "In a financial-aid savings workshop",
      prompt:
        "Two savers deposit principals P_1 and P_2 = 3P_1 into identical accounts modeled by P(1 + 0.045/4)^(4t). Why does the second balance stay exactly triple the first balance at every time t?",
      choices: [
        "Both principals multiply the identical growth factor (1 + 0.045/4)^(4t)",
        "Tripling the principal triples the quarterly interest rate 0.045/4",
        "Compounding four times yearly cancels differences in starting deposit",
      ],
      correct: 0,
    },
    show: {
      prompt:
        "For f(x) = 50 - 6|2x + 8|, view |2x + 8| as a single nonnegative quantity to determine the maximum value of f(x), where it occurs, and why f(x) cannot rise higher.",
      choices: [
        "Maximum 50 at x = 4, because 6|2x + 8| stays negative",
        "Maximum 44 at x = -4, because |2x + 8| has minimum value 1",
        "Maximum 50 at x = -4, because subtracting nonnegative 6|2x + 8| lowers 50",
      ],
      correct: 2,
      rubric: {
        what: "interpreting complicated expressions by chunking composite sub-expressions as single quantities",
        notYet:
          "Expands complicated expressions unnecessarily or ignores nonnegativity of squared or absolute-value chunks.",
        partly:
          "Identifies the optimal value of the chunk yet makes a sign slip when solving for the matching x-input.",
        yes: "Treats composite factors and nonnegative blocks as single entities to deduce bounds, extrema, and scaling behavior cleanly.",
      },
    },
  },

  "ccss.math.hsa.sse.a.2": {
    materials:
      "structural pattern cards, u-substitution overlay strips, factoring-pattern matrices, and dry-erase boards",
    teach:
      "Recognizing hidden algebraic structure lets you rewrite higher-degree or layered expressions cleanly without brute-force expansion. Scan for familiar blueprints in disguise: x^4 - 81 is (x^2)^2 - 9^2, a nested difference of squares; (x + 2)^2 - 7(x + 2) + 10 is a standard quadratic in u = x + 2; and (x^2 + 4) / (x^2 + 1) splits structurally as [(x^2 + 1) + 3] / (x^2 + 1) = 1 + 3 / (x^2 + 1). Spotting the outer pattern turns a complex expression into one transparent rewrite.",
    guided: {
      prompt:
        "Use nested difference-of-squares structure to factor x^4 - 81 completely over the integers.",
      choices: [
        "(x - 3)(x + 3)(x^2 + 9)",
        "(x - 3)^2(x + 3)^2",
        "(x^2 - 9)^2",
      ],
      correct: 0,
      hint: "Factor x^4 - 81 first as (x^2 - 9)(x^2 + 9), then factor the remaining difference of squares (x^2 - 9).",
    },
    practice: {
      prompt:
        "Substitute u = x + 2 to factor (x + 2)^2 - 7(x + 2) + 10 completely, then simplify the resulting linear factors.",
      choices: [
        "(x - 5)(x - 2)",
        "x(x - 3)",
        "(x + 7)(x + 4)",
      ],
      correct: 1,
    },
    sort: {
      prompt:
        "Connect each algebraic expression to the structural factoring pattern that rewrites it.",
      pairs: [
        ["16a^2 - 25b^2", "Difference of squares: (4a - 5b)(4a + 5b)"],
        ["x^4 - 5x^2 + 4", "Quadratic in x^2: (x - 2)(x + 2)(x - 1)(x + 1)"],
        ["8x^3 - 27", "Difference of cubes: (2x - 3)(4x^2 + 6x + 9)"],
        ["x^2 + 10x + 25 - y^2", "Perfect square minus square: (x + 5 - y)(x + 5 + y)"],
      ],
    },
    check: {
      prompt:
        "Rewrite (x^2 + 4) / (x^2 + 1) structurally by expressing the numerator as (x^2 + 1) + 3. Which equivalent form immediately proves the value always exceeds 1?",
      choices: [
        "4 / (x^2 + 1)",
        "1 + 4 / (x^2 + 1)",
        "1 + 3 / (x^2 + 1)",
      ],
      correct: 2,
    },
    reteach:
      "Before expanding parentheses, scan for three clues: (1) a common GCF across all terms, (2) a repeated parenthesized group that can be temporarily renamed u, or (3) perfect squares or cubes separated by a minus sign. Remember that a sum of squares like x^2 + 9 does not factor over the real numbers.",
    transfer: {
      setting: "In an architectural tile-layout studio",
      prompt:
        "A square courtyard of side (s + 5) meters surrounds a centered square fountain of side (s - 1) meters. Apply difference-of-squares structure to (s + 5)^2 - (s - 1)^2 to simplify the walkway area.",
      choices: [
        "4(s + 6), obtained by combining the inner constants",
        "12(s + 2), obtained from [(s + 5) - (s - 1)][(s + 5) + (s - 1)]",
        "6(2s + 6), obtained by subtracting the constants directly",
      ],
      correct: 1,
    },
    show: {
      prompt:
        "Factor both 2x^4 - 18x^2 and (3y - 1)^2 - 16 completely over the integers, pulling out every common factor.",
      choices: [
        "2x^2(x - 3)(x + 3) and 3(3y - 5)(y + 1)",
        "2x^2(x - 9)(x + 1) and (3y - 17)(3y + 15)",
        "2x^2(x - 3)^2 and (3y - 4)(3y + 4)",
      ],
      correct: 0,
      rubric: {
        what: "recognizing algebraic structure to rewrite and factor multi-layered expressions completely",
        notYet:
          "Stops after one factoring layer, misapplies difference of squares to sums of squares, or omits common numeric GCFs.",
        partly:
          "Identifies the structural template (u-substitution or difference of squares) yet leaves a final factor unsimplified.",
        yes: "Spots nested patterns, u-substitutions, and GCFs cleanly to produce completely factored or structurally simplified forms.",
      },
    },
  },

  "ccss.math.hsa.sse.b.3": {
    materials:
      "three-form quadratic cards, completing-the-square tiles, parabola feature charts, and graphing calculators",
    teach:
      "Any quadratic expression can be written in three equivalent forms, each engineered to display a specific property at a glance. Standard form ax^2 + bx + c directly shows the y-intercept (0, c). Factored form a(x - r_1)(x - r_2) immediately reveals the zeros r_1 and r_2 where the output hits zero. Vertex form a(x - h)^2 + k—obtained by completing the square—directly displays the maximum (when a < 0) or minimum (when a > 0) value k and the input h where it occurs.",
    guided: {
      prompt:
        "Rewrite f(x) = x^2 - 8x + 12 in factored form to expose its zeros and in vertex form to expose its minimum value.",
      choices: [
        "(x - 3)(x - 4) for zeros 3, 4; (x - 4)^2 + 4 for minimum 4",
        "(x - 2)(x - 6) for zeros 2, 6; (x - 4)^2 - 4 for minimum -4",
        "(x + 2)(x + 6) for zeros -2, -6; (x - 8)^2 - 52 for minimum -52",
      ],
      correct: 1,
      hint: "Find two numbers multiplying to +12 and adding to -8 for factoring; complete the square with (-8/2)^2 = 16 for vertex form.",
    },
    practice: {
      prompt:
        "A signal flare follows height h(t) = -5t^2 + 30t + 35 meters after t seconds. Rewrite h(t) in factored form to find when it strikes the ground (h = 0).",
      choices: [
        "-5(t - 5)(t + 1), landing at t = 5 seconds",
        "-5(t + 7)(t - 1), landing at t = 1 second",
        "-5(t - 7)(t + 1), landing at t = 7 seconds",
      ],
      correct: 2,
    },
    sort: {
      prompt:
        "Pair each question about a quadratic model with the algebraic form that exposes the answer directly.",
      pairs: [
        ["Starting height when t = 0", "Standard form: -5t^2 + 30t + 35"],
        ["Time when flare height returns to 0", "Factored form: -5(t - 7)(t + 1)"],
        ["Peak height and time of peak", "Vertex form: -5(t - 3)^2 + 80"],
        ["Axis of symmetry from zeros r_1 and r_2", "Midpoint x = (r_1 + r_2) / 2"],
      ],
    },
    check: {
      prompt:
        "Complete the square on P(x) = -2x^2 + 24x - 40 to write it in vertex form and read off the maximum value.",
      choices: [
        "P(x) = -2(x - 6)^2 + 32, showing maximum 32 at x = 6",
        "P(x) = -2(x - 6)^2 - 112, showing maximum -112 at x = 6",
        "P(x) = -2(x - 12)^2 + 104, showing maximum 104 at x = 12",
      ],
      correct: 0,
    },
    reteach:
      "When completing the square with a leading coefficient a ≠ 1, factor a out of the x^2 and x terms first and watch the balancing constant outside: adding +36 inside -2(x^2 - 12x + 36) actually subtracts 72 from the overall expression, so add +72 outside to keep the quadratic equivalent. Plugging x = 0 into your vertex form should always return the original c.",
    transfer: {
      setting: "In a concert-venue pricing office",
      prompt:
        "Venue revenue is modeled by R(p) = -4p^2 + 120p - 500 for ticket price p in dollars. Rewrite R(p) in vertex form to determine the revenue-maximizing price and peak revenue.",
      choices: [
        "R(p) = -4(p - 15)^2 - 1400, peaking at p = $15",
        "R(p) = -4(p - 30)^2 + 400, peaking at p = $30",
        "R(p) = -4(p - 15)^2 + 400, peaking at $400 when p = $15",
      ],
      correct: 2,
    },
    show: {
      prompt:
        "Transform g(x) = 3x^2 - 18x + 15 into both its factored form (to state its zeros) and its vertex form (to state its minimum value).",
      choices: [
        "3(x - 1)(x - 5) with zeros 1, 5; 3(x - 3)^2 + 6 with minimum 6",
        "3(x - 1)(x - 5) with zeros 1, 5; 3(x - 3)^2 - 12 with minimum -12",
        "3(x + 1)(x + 5) with zeros -1, -5; 3(x - 3)^2 - 12 with minimum -12",
      ],
      correct: 1,
      rubric: {
        what: "rewriting quadratics into factored and vertex forms to reveal zeros, maxima, and minima",
        notYet:
          "Confuses zeros with vertex coordinates or forgets to scale the balancing constant by the factored leading coefficient.",
        partly:
          "Factors quadratics to locate zeros cleanly yet slips on balancing the constant when converting to vertex form.",
        yes: "Converts fluently among standard, factored, and vertex forms and reads zeros, intercepts, and extrema accurately.",
      },
    },
  },

  "ccss.math.hsa.sse.b.3c": {
    materials:
      "exponent-law regrouping cards, time-unit conversion strips, compound-rate tables, and scientific calculators",
    teach:
      "Properties of exponents—especially b^(mn) = (b^m)^n and b^(t + c) = b^t · b^c—let you rewrite an exponential expression to reveal its true percent growth or decay rate over a different time interval without changing a single output value. To convert an annual growth factor 1.08^t into quarterly periods, write 1.08^t = (1.08^(1/4))^(4t) ≈ (1.0194)^(4t), exposing a 1.94% quarterly rate rather than dividing 8% linearly by 4. Similarly, moving an integer exponent inside groups daily decay into exact weekly decay.",
    guided: {
      prompt:
        "An account grows annually via V(t) = 1500(1.08)^t for t years. Which equivalent rewrite exposes the approximate quarterly (four times yearly) growth rate?",
      choices: [
        "V(t) = 1500(1.08^(1/4))^(4t) ≈ 1500(1.0194)^(4t), about 1.94% per quarter",
        "V(t) = 1500(1.02)^(4t), because 8% divided by 4 equals 2% per quarter",
        "V(t) = 1500(1.08^4)^(t/4) ≈ 1500(1.3605)^(t/4), about 36.05% per quarter",
      ],
      correct: 0,
      hint: "Rewrite the exponent t as (1/4)(4t) so the inner base 1.08^(1/4) applies once per quarter.",
    },
    practice: {
      prompt:
        "A bacterial culture doubles every 3 hours according to P(h) = 250(2)^(h/3). Regroup the exponent to reveal the approximate hourly percent increase.",
      choices: [
        "P(h) ≈ 250(1.333)^h, growing by 33.3% per hour",
        "P(h) ≈ 250(1.260)^h, growing by 26.0% per hour",
        "P(h) ≈ 250(1.667)^h, growing by 66.7% per hour",
      ],
      correct: 1,
    },
    sort: {
      prompt:
        "Link each regrouped exponential expression to the equivalent time-interval rate it exposes.",
      pairs: [
        ["(1.05)^(12t) = (1.05^12)^t ≈ (1.796)^t", "Annual growth factor from monthly 5% growth"],
        ["(0.5)^(t/10) = (0.5^(1/10))^t ≈ (0.933)^t", "Annual retention factor for 10-year half-life"],
        ["400(2)^(t + 3) = 3200(2)^t", "Initial value shifted 3 time units earlier"],
        ["(1.20)^(d/7) = (1.20^(1/7))^d ≈ (1.0264)^d", "Daily growth factor from weekly 20% growth"],
      ],
    },
    check: {
      prompt:
        "A medical tracer decays daily according to M(d) = 80(0.84)^d for d days. Which equivalent form reveals the weekly retention factor in terms of w = d / 7 weeks?",
      choices: [
        "80(0.84 / 7)^w ≈ 80(0.120)^w",
        "80(0.84^(1/7))^w ≈ 80(0.975)^w",
        "80(0.84^7)^w ≈ 80(0.295)^w",
      ],
      correct: 2,
    },
    reteach:
      "Always verify your regrouped exponent by multiplying the inner and outer exponents back together: (b^k)^(t/k) = b^t and (b^(1/k))^(kt) = b^t. Never divide or multiply a percent rate linearly when changing time periods, because exponential rates compound multiplicatively through roots and powers.",
    transfer: {
      setting: "In an ecological wetlands monitoring unit",
      prompt:
        "Invasive reed coverage grows according to A(t) = 60(1.03)^(4t), where t is years elapsed. Rewrite A(t) to reveal the effective annual percent growth rate.",
      choices: [
        "A(t) = 60(1.03^4)^t ≈ 60(1.1255)^t, about 12.55% per year",
        "A(t) = 60(1.12)^t, exactly 12.00% per year",
        "A(t) = 60(1.03^(1/4))^t ≈ 60(1.0074)^t, about 0.74% per year",
      ],
      correct: 0,
    },
    show: {
      prompt:
        "Use exponent rules on Q(t) = 120(0.5)^(t/6) to find the approximate 1-unit percent decay rate, and rewrite 120(0.5)^((t - 6)/6) to expose its equivalent starting coefficient.",
      choices: [
        "Decay of 8.33% per unit t; shifted form equals 60(0.5)^(t/6)",
        "Decay of 10.91% per unit t; shifted form equals 240(0.5)^(t/6)",
        "Decay of 89.09% per unit t; shifted form equals 240(0.5)^(t/6)",
      ],
      correct: 1,
      rubric: {
        what: "applying exponent properties to rewrite exponential expressions and reveal equivalent interval growth or decay rates",
        notYet:
          "Divides or multiplies percent rates linearly across time intervals or confuses retention factor with decay percent.",
        partly:
          "Applies power-of-a-power regrouping accurately yet reports the retention factor (0.8909) instead of the percent drop (10.91%).",
        yes: "Regroups exponents accurately using power and product laws and converts bases into exact percent growth or decay rates.",
      },
    },
  },

  "ccss.math.hsa.sse.b.4": {
    materials:
      "shifted-series cancellation strips, geometric-series formula cards, financial savings tables, and calculators",
    teach:
      "A finite geometric series sums n terms beginning at a with a constant ratio r ≠ 1: S = a + ar + ar^2 + ... + ar^(n - 1). Multiplying the whole sum by r creates a shifted copy rS = ar + ar^2 + ... + ar^n. Subtracting S - rS cancels every interior term in one stroke, leaving S(1 - r) = a - ar^n = a(1 - r^n) and producing the closed formula S = a(1 - r^n) / (1 - r). This single identity computes multi-year annuities, savings plans, and geometric rebound totals directly.",
    guided: {
      prompt:
        "Starting from S = 5 + 5(3) + 5(3)^2 + 5(3)^3 + 5(3)^4 + 5(3)^5, multiply by 3 and subtract S - 3S. Which collapsed equation and sum result?",
      choices: [
        "S(1 - 3) = 5(1 - 3^5), leaving S = 605",
        "S(1 + 3) = 5(1 - 3^6), leaving S = 910",
        "S(1 - 3) = 5(1 - 3^6), leaving S = 1,820",
      ],
      correct: 2,
      hint: "Count the exponents from 3^0 through 3^5—there are 6 terms, so 3S ends with 5(3)^6.",
    },
    practice: {
      prompt:
        "Evaluate the exact sum of the first 7 terms of the geometric series beginning 4 + 8 + 16 + 32 using S_n = a(1 - r^n) / (1 - r).",
      choices: [
        "508",
        "252",
        "512",
      ],
      correct: 0,
    },
    sort: {
      prompt:
        "Associate each finite geometric sum with its closed-form setup and exact total.",
      pairs: [
        ["3 + 6 + 12 + 24 + 48 (5 terms)", "3(1 - 2^5) / (1 - 2) = 93"],
        ["16 + 8 + 4 + 2 + 1 (5 terms)", "16(1 - 0.5^5) / (1 - 0.5) = 31"],
        ["2 - 6 + 18 - 54 (4 terms)", "2(1 - (-3)^4) / (1 - (-3)) = -40"],
        ["a = 10, r = 1 across 6 identical terms", "Formula r ≠ 1 does not apply; sum is 60"],
      ],
    },
    check: {
      prompt:
        "A testing sphere rebounds 80 cm on its first bounce, and each later rebound reaches 0.75 of the previous height. What total vertical rebound height accumulates across its first 4 rebounds?",
      choices: [
        "185.00 cm",
        "218.75 cm",
        "243.75 cm",
      ],
      correct: 1,
    },
    reteach:
      "Check the exponent n carefully before evaluating a(1 - r^n) / (1 - r): n counts the TOTAL NUMBER OF TERMS, not the last exponent shown. A series running from r^0 to r^7 contains 8 terms (0 through 7 inclusive), so its closed form raises r to the 8th power.",
    transfer: {
      setting: "In a personal-finance savings plan",
      prompt:
        "At the start of each year for 5 years, Jordan deposits $1,000 into an account earning 6% annual interest (r = 1.06). At the close of Year 5, total value equals 1000(1.06) + 1000(1.06)^2 + 1000(1.06)^3 + 1000(1.06)^4 + 1000(1.06)^5. Rounded to the nearest dollar, what is the balance?",
      choices: [
        "$5,637",
        "$5,975",
        "$6,334",
      ],
      correct: 1,
    },
    show: {
      prompt:
        "Apply the shifted-subtraction derivation to S = 6 + 6(0.5) + 6(0.5)^2 + 6(0.5)^3 + 6(0.5)^4 + 6(0.5)^5 + 6(0.5)^6 + 6(0.5)^7, and express its exact sum as a reduced fraction.",
      choices: [
        "S(1 - 0.5) = 6(1 - 0.5^7), yielding 381/32",
        "S(1 + 0.5) = 6(1 - 0.5^8), yielding 255/64",
        "S(1 - 0.5) = 6(1 - 0.5^8), yielding 765/64",
      ],
      correct: 2,
      rubric: {
        what: "deriving the finite geometric-series formula via shifted subtraction and evaluating finite geometric sums",
        notYet:
          "Uses the final exponent instead of the term count n, adds instead of subtracting rS, or misidentifies the first term a.",
        partly:
          "Applies S_n = a(1 - r^n) / (1 - r) accurately for simple integer ratios yet slips on negative ratios or shifted first terms.",
        yes: "Derives S(1 - r) = a(1 - r^n) cleanly by shifted cancellation and evaluates numeric and financial geometric sums accurately.",
      },
    },
  },
};
