/**
 * Wave 4 authored skill lessons — High School Math Grades 11–12 (24 skills).
 *
 * Covers 12 Grade 11 skills (6 Calculus + 6 AP Statistics) compiled into
 * `math-g11-lessons-fall-2026.ts` and 12 Grade 12 skills (6 Calculus +
 * 6 AP Statistics) compiled into `math-g12-lessons-fall-2026.ts` by
 * `scripts/curriculum/k12-9-wave4-lesson-packs.mjs`.
 */
export const lessons = {
  // =========================================================================
  // GRADE 11 — CALCULUS & AP STATISTICS (12 skills)
  // =========================================================================

  "aivo.math.11.basic-derivative-rules": {
    materials:
      "derivative-rule reference cards, radian sine-cosine slope wheels, graphing calculator, and term-by-term annotation sheets",
    teach:
      "Differentiation distributes cleanly across sums and differences, letting you find the slope rule of a multi-term expression one term at a time. Apply the power rule d/dx[xⁿ] = n·xⁿ⁻¹, pull numerical factors in front via the constant-multiple rule d/dx[c·g(x)] = c·g′(x), and send any standalone constant to 0 because a flat line has zero slope. In radian measure, d/dx[sin(x)] = cos(x) and d/dx[cos(x)] = −sin(x); tracking that negative sign on cosine is critical. For example, differentiating f(x) = 4x³ − 5x² + 6cos(x) + 9 term by term yields f′(x) = 12x² − 10x − 6sin(x).",
    guided: {
      prompt:
        "Differentiate the polynomial g(x) = 3x⁴ − 2x² + 7x − 11 term by term using the power, constant-multiple, sum, and constant rules. Which expression equals g′(x)?",
      choices: [
        "12x³ − 4x + 7",
        "12x³ − 4x − 11",
        "3x³ − 2x + 7",
      ],
      correct: 0,
      hint: "Multiply each coefficient by its exponent, lower each power of x by 1, and send the constant −11 to 0.",
    },
    practice: {
      prompt:
        "Find the derivative h′(t) for h(t) = 5sin(t) − 4cos(t) + 2t³, where t is measured in radians.",
      choices: [
        "5cos(t) − 4sin(t) + 6t²",
        "5cos(t) + 4sin(t) + 6t²",
        "−5cos(t) + 4sin(t) + 6t²",
      ],
      correct: 1,
    },
    sort: {
      prompt:
        "Match each polynomial or radian trigonometric function on the left to its exact derivative on the right.",
      pairs: [
        ["p(x) = x⁵ − 3x + 8", "5x⁴ − 3"],
        ["q(x) = 4x³ + 2sin(x)", "12x² + 2cos(x)"],
        ["r(x) = 6cos(x) − x²", "−6sin(x) − 2x"],
        ["s(x) = 7x − 5cos(x)", "7 + 5sin(x)"],
      ],
    },
    check: {
      prompt:
        "Given f(x) = x⁴ − 8x + 3sin(x) with x in radians, differentiate f and evaluate f′(0).",
      choices: [
        "−8, because f′(x) = 4x³ − 8 + 3sin(x) gives 0 − 8 + 0 at x = 0",
        "−11, because f′(x) = 4x³ − 8 − 3cos(x) gives 0 − 8 − 3 at x = 0",
        "−5, because f′(x) = 4x³ − 8 + 3cos(x) gives 0 − 8 + 3 at x = 0",
      ],
      correct: 2,
    },
    reteach:
      "Draw vertical bars between plus and minus signs before differentiating so each term sits in its own box. In each box, check whether you see a power xⁿ, a constant, sin(x), or cos(x), and apply only that box's rule while carrying its front coefficient straight down. Use the four-step radian cycle sin(x) → cos(x) → −sin(x) → −cos(x) → sin(x) to verify signs, especially when subtracting a cosine term creates a double negative.",
    transfer: {
      setting: "In an acoustics testing lab",
      prompt:
        "A speaker cone's vertical displacement (in millimeters) over phase angle t (in radians) is modeled by y(t) = 0.5t² − 3cos(t) + 4. Which formula gives its instantaneous rate of change y′(t)?",
      choices: [
        "t + 3sin(t)",
        "t − 3sin(t)",
        "0.5t + 3sin(t) + 4",
      ],
      correct: 0,
    },
    show: {
      prompt:
        "Differentiate P(x) = (1/3)x⁶ − 5x² + 8sin(x) − 2cos(x) + 14 (with x in radians) and find the exact numerical value of P′(0).",
      choices: [
        "P′(x) = 2x⁵ − 10x − 8cos(x) + 2sin(x), giving P′(0) = −8",
        "P′(x) = 2x⁵ − 10x + 8cos(x) + 2sin(x), giving P′(0) = 8",
        "P′(x) = 2x⁵ − 10x + 8cos(x) + 2sin(x) + 14, giving P′(0) = 22",
      ],
      correct: 1,
      rubric: {
        what: "differentiating polynomials and sine-cosine sums with power, sum, constant-multiple, and radian trigonometric rules",
        notYet:
          "Leaves constant terms nonzero, drops exponent multipliers during power-rule steps, or flips signs on sine and cosine derivatives.",
        partly:
          "Applies the power and sum rules accurately to polynomial terms, yet misapplies the sign of d/dx[cos(x)] or miscomputes the evaluation at x = 0.",
        yes: "Differentiates multi-term polynomial and sine-cosine combinations accurately term by term and evaluates the resulting derivative correctly.",
      },
    },
  },

  "aivo.math.11.classify-discontinuities": {
    materials:
      "piecewise graph cards, three-condition continuity checklists, dry-erase coordinate boards, and discontinuity sorting cards",
    teach:
      "A function f is continuous at x = c if and only if three conditions all hold: f(c) is defined, the two-sided limit lim(x→c) f(x) exists as a finite number, and lim(x→c) f(x) = f(c). When continuity breaks at c, the limit behavior classifies the break into one of three types. A removable discontinuity has equal finite left and right limits (a hole or displaced dot that redefining a single value f(c) repairs); a jump discontinuity has finite but unequal one-sided limits; an infinite discontinuity has at least one side growing unboundedly toward +∞ or −∞ along a vertical asymptote.",
    guided: {
      prompt:
        "A graph approaches y = 4 from both the left and right of x = 2, while the plotted solid dot sits at (2, 7). How is this break classified, and what single change joins the curve?",
      choices: [
        "Jump discontinuity; shifting the entire right branch upward by 3 units joins both sides",
        "Removable discontinuity; redefining f(2) = 4 fills the open hole and restores continuity",
        "Infinite discontinuity; no finite point value can bridge the vertical gap at x = 2",
      ],
      correct: 1,
      hint: "Compare the left-hand limit, the right-hand limit, and the plotted height f(2) against the three continuity conditions.",
    },
    practice: {
      prompt:
        "Factor the rational function f(x) = (x² − 16) / (x² − 2x − 8) to classify its discontinuities at x = 4 and x = −2.",
      choices: [
        "Infinite discontinuities at both x = 4 and x = −2 because both inputs make the denominator zero",
        "Jump discontinuity at x = 4 and removable discontinuity at x = −2 after canceling factors",
        "Removable discontinuity at x = 4 and infinite discontinuity at x = −2 after canceling (x − 4)",
      ],
      correct: 2,
    },
    sort: {
      prompt:
        "Match each local graph behavior around x = c to its exact continuity classification.",
      pairs: [
        ["Left limit = 5, right limit = 5, f(c) = 5", "Continuous at x = c"],
        ["Left limit = 5, right limit = 5, f(c) undefined", "Removable discontinuity"],
        ["Left limit = −1, right limit = 3, f(c) = 3", "Jump discontinuity"],
        ["Left limit = −∞, right limit = +∞, f(c) undefined", "Infinite discontinuity"],
      ],
    },
    check: {
      prompt:
        "A piecewise function is defined by g(x) = 2x + 1 for x < 3, g(3) = 7, and g(x) = x² − 2 for x > 3. What is true about g at x = 3?",
      choices: [
        "Continuous at x = 3 because both one-sided limits and g(3) all equal 7",
        "Jump discontinuity at x = 3 because two different algebraic rules meet there",
        "Removable discontinuity at x = 3 because g(3) = 7 sits off the right-hand parabola",
      ],
      correct: 0,
    },
    reteach:
      "Run the continuity checklist in strict sequence at any suspected break x = c. First find the left limit and right limit as x nears c. If either side shoots to +∞ or −∞, classify it immediately as an infinite discontinuity. If both sides settle at different finite heights, classify it as a jump discontinuity. Only when both sides approach the exact same finite height L do you compare L with f(c): equal means continuous, while missing or unequal means removable.",
    transfer: {
      setting: "In a municipal parcel-rate audit",
      prompt:
        "A courier charges 5 + 0.50w dollars for parcel weights 0 < w ≤ 2 kg and 8 + 0.50w dollars for weights w > 2 kg. Which classification describes the cost graph at w = 2 kg?",
      choices: [
        "Removable discontinuity because changing the single price at w = 2 kg closes the step",
        "Jump discontinuity because the left limit is 6 dollars while the right limit is 9 dollars",
        "Infinite discontinuity because shipping cost grows without bound immediately past 2 kg",
      ],
      correct: 1,
    },
    show: {
      prompt:
        "Consider h(x) = (x² − 1) / (x − 1) for x < 1, h(1) = 5, and h(x) = 3x − 1 for x > 1. Classify the continuity at x = 1 and state what adjustment, if any, makes h continuous there.",
      choices: [
        "Jump discontinuity at x = 1; shifting the right branch down by 3 units joins both pieces",
        "Infinite discontinuity at x = 1; canceling (x − 1) still leaves a vertical asymptote",
        "Removable discontinuity at x = 1; redefining h(1) = 2 matches both one-sided limits of 2",
      ],
      correct: 2,
      rubric: {
        what: "testing continuity with the three-part definition and classifying removable, jump, and infinite discontinuities",
        notYet:
          "Labels any zero denominator as an infinite break or calls any piecewise boundary a jump without checking one-sided limits.",
        partly:
          "Identifies common graphical breaks, yet overlooks canceling factors in rational expressions or leaves out how redefining one value repairs a hole.",
        yes: "Evaluates one-sided limits and point values accurately to confirm continuity or classify removable, jump, and infinite discontinuities with exact repair criteria.",
      },
    },
  },

  "aivo.math.11.compare-with-boxplots": {
    materials:
      "aligned side-by-side boxplot strips, five-number summary cards, metric rulers, and comparative SOCS writing frames",
    teach:
      "Side-by-side boxplots drawn on a single shared axis allow direct comparison of two quantitative groups in context. The inner bar of each box marks the median (Q₂), showing typical center, while the box width equals the interquartile range (IQR = Q₃ − Q₁), measuring the variability of the middle 50% of values. Relative box placement reveals how strongly groups separate: for example, when Group A's Q₁ exceeds Group B's median, at least 75% of Group A sits above at least 50% of Group B. Strong comparisons always use explicit comparative words ('higher than', 'wider than') with units.",
    guided: {
      prompt:
        "Aligned travel-time boxplots (in minutes) show Route East with five-number summary (20, 26, 31, 36, 44) and Route West with (18, 22, 27, 38, 52). How do their centers and middle-half spreads compare?",
      choices: [
        "Route West has a higher median time and a tighter middle-half spread than Route East",
        "Both routes share identical middle-half variability, while Route West tends to take longer",
        "Route East has a higher median time (31 vs 27 min) and smaller spread (IQR 10 vs 16 min)",
      ],
      correct: 2,
      hint: "Read the middle number of each five-number summary for the medians, then subtract Q₃ − Q₁ for each route's IQR.",
    },
    practice: {
      prompt:
        "Aligned boxplots of battery lifespan (in hours) report Brand K with Q₁ = 14, median = 16, Q₃ = 18, and Brand M with Q₁ = 10, median = 13.5, Q₃ = 15.5. Which comparison is directly supported by the quartiles?",
      choices: [
        "At least 75% of Brand K batteries lasted longer than at least half of Brand M, with tighter IQR (4 vs 5.5 hr)",
        "Every Brand K battery outlasted every Brand M battery because Brand K's entire box lies above Brand M's box",
        "Brand M delivers a higher typical lifespan because its interquartile range of 5.5 hours exceeds Brand K's 4 hours",
      ],
      correct: 0,
    },
    sort: {
      prompt:
        "Clinic A wait times (min) have summary (8, 12, 15, 18, 22) and Clinic B wait times have (8, 12, 19, 28, 46). Match each feature to its exact comparison.",
      pairs: [
        ["Typical center (median)", "Clinic B is 4 minutes higher (19 vs 15 min)"],
        ["Middle-half spread (IQR)", "Clinic B is 10 minutes wider (16 vs 6 min)"],
        ["Overall range (max − min)", "Clinic B spans 38 min vs Clinic A's 14 min"],
        ["Distribution shape", "Clinic A is symmetric while Clinic B is right-skewed"],
      ],
    },
    check: {
      prompt:
        "Aligned quiz-score boxplots (out of 50) show Section 1 with (28, 35, 40, 44, 49) and Section 2 with (20, 32, 40, 47, 50). Which comparison accurately captures both groups?",
      choices: [
        "Section 2 performed higher overall because its top score of 50 beats Section 1's 49",
        "Both sections share a 40-point median, while Section 2 varies more widely (IQR 15 vs 9)",
        "Section 1 shows greater middle-half variability because its lower quartile sits higher at 35",
      ],
      correct: 1,
    },
    reteach:
      "Inspect aligned boxplots with a three-step visual sweep on the shared number line. First compare the two median bars to state which group tends higher and by how many units. Second measure each box width (Q₃ − Q₁) to identify which group varies more across its middle half, noting any flagged outliers. Remember that a longer box or whisker shows wider spread rather than more data points, because each of the four boxplot sections holds roughly 25% of that group.",
    transfer: {
      setting: "In an agricultural yield trial",
      prompt:
        "Side-by-side boxplots of wheat yield (bushels/acre) show Schedule P with Q₁ = 54, median = 60, Q₃ = 65 plus one low outlier at 36, and Schedule Q with Q₁ = 50, median = 58, Q₃ = 72 and no outliers. Which evidence supports picking Schedule P for dependable typical yields?",
      choices: [
        "Schedule P removes all low-yield risk because every plot stays above 54 bushels/acre",
        "Schedule Q posts both a higher median yield and a tighter middle-half spread across plots",
        "Schedule P pairs a higher median (60 vs 58) with half the IQR (11 vs 22), plus one outlier",
      ],
      correct: 2,
    },
    show: {
      prompt:
        "Aligned boxplots compare daily solar generation (kWh) in July (30, 38, 42, 46, 51) and October (14, 21, 29, 36, 44). Which complete contextual comparison accurately addresses center, spread, and quartile separation?",
      choices: [
        "July has higher median (42 vs 29 kWh), smaller IQR (8 vs 15 kWh), and Q₁ (38) > October Q₃ (36)",
        "October shows smaller middle-half spread (8 vs 15 kWh) and overlaps completely across July's central box",
        "July contains more recorded sample days because its median sits 13 kWh above October's median bar",
      ],
      correct: 0,
      rubric: {
        what: "comparing two quantitative distributions in context using aligned boxplots, medians, and interquartile ranges",
        notYet:
          "Lists summaries separately with no comparison, mistakes a wider box for a larger sample size, or confuses range with IQR.",
        partly:
          "Compares medians accurately in context, yet miscomputes one group's IQR or overstates full separation when whiskers overlap.",
        yes: "Uses explicit comparative language with units to contrast medians, IQRs, shape, and quartile overlap accurately across aligned boxplots.",
      },
    },
  },

  "aivo.math.11.conditional-probability": {
    materials:
      "two-way contingency tables, weighted probability tree mats, fraction-to-decimal strips, and four-function calculators",
    teach:
      "Conditional probability P(A | B) measures the probability of event A once the sample space is restricted exclusively to outcomes where condition B occurred: P(A | B) = P(A ∩ B) / P(B). In a two-way table, the given condition selects one single row or column whose subtotal replaces the grand total as the denominator. In a tree diagram, follow all branch paths ending in the given outcome, sum their joint probabilities for the denominator, and put the target path's joint probability in the numerator. Reversing the condition swaps the denominator, so P(A | B) and P(B | A) usually differ sharply.",
    guided: {
      prompt:
        "A survey of 200 students cross-tabulates commute mode and punctuality: of 120 bus riders, 96 were on time and 24 were late; of 80 walkers, 72 were on time and 8 were late. Compute P(Late | Bus).",
      choices: [
        "24/120 = 0.20, restricting the denominator to the 120 bus riders",
        "24/200 = 0.12, dividing late bus riders by all 200 surveyed students",
        "24/32 = 0.75, restricting the denominator to the 32 late arrivals",
      ],
      correct: 0,
      hint: "The vertical bar reads 'given Bus', so cover the walker row and divide late bus riders by the bus-rider row total.",
    },
    practice: {
      prompt:
        "A clinic screens 250 adults: 50 have a vitamin deficiency (40 test positive, 10 test negative) and 200 do not (30 test positive, 170 test negative). Compare P(Positive | Deficient) with P(Deficient | Positive).",
      choices: [
        "Both equal 40/250 = 0.16 because both probabilities share the same overlapping cell of 40 adults",
        "P(Positive | Deficient) = 40/70 ≈ 0.571, whereas P(Deficient | Positive) = 40/50 = 0.80",
        "P(Positive | Deficient) = 40/50 = 0.80, whereas P(Deficient | Positive) = 40/70 ≈ 0.571",
      ],
      correct: 2,
    },
    sort: {
      prompt:
        "A plant produces 60% of bolts on Machine X (5% defective) and 40% on Machine Y (10% defective). Match each probability expression to its exact tree-diagram value.",
      pairs: [
        ["P(Machine X and Defective)", "0.03"],
        ["P(Defective)", "0.07"],
        ["P(Defective | Machine Y)", "0.10"],
        ["P(Machine X | Defective)", "3/7 (about 0.429)"],
      ],
    },
    check: {
      prompt:
        "A forecast estimates a 0.25 probability of rain tomorrow. If it rains, a coastal bridge closes with probability 0.48; if it stays dry, the bridge closes with probability 0.04. Given that the bridge closes tomorrow, what is the probability that it rained?",
      choices: [
        "0.12, multiplying the 0.25 rain probability by the 0.48 closure branch rate",
        "0.80, dividing the 0.12 rain-and-closure path by total closure rate 0.15",
        "0.48, reading the conditional closure probability straight off the rain branch",
      ],
      correct: 1,
    },
    reteach:
      "Circle the condition phrase after 'given that', 'among', or 'if' before setting up any ratio, because that group fixes your denominator. On a two-way table, physically mask every row or column outside the circled group so only the relevant subtotal stays visible. On a tree diagram, multiply along every branch ending in the given event, add those products together for the denominator, and place only the desired branch product on top.",
    transfer: {
      setting: "In a cybersecurity alert review",
      prompt:
        "Only 5% of incoming network sessions are intrusion attempts. A monitor flags 80% of actual intrusions and falsely flags 10% of benign sessions. Given that a session is flagged, what is the probability that it is a true intrusion?",
      choices: [
        "8/27 (about 0.296), since benign false flags (0.095) exceed true flags (0.040)",
        "0.800, because the network monitor accurately flags 80% of all genuine intrusions",
        "0.040, multiplying the 5% intrusion rate by the 80% true-flag detection rate",
      ],
      correct: 0,
    },
    show: {
      prompt:
        "A district audits 300 robotics kits: Supplier A shipped 180 kits (162 passed, 18 needed repair) and Supplier B shipped 120 kits (96 passed, 24 needed repair). Find both P(Repair | Supplier B) and P(Supplier B | Repair).",
      choices: [
        "P(Repair | B) = 24/300 = 0.08 and P(B | Repair) = 24/120 = 0.20",
        "P(Repair | B) = 24/42 ≈ 0.571 and P(B | Repair) = 24/120 = 0.20",
        "P(Repair | B) = 24/120 = 0.20 and P(B | Repair) = 24/42 ≈ 0.571",
      ],
      correct: 2,
      rubric: {
        what: "computing and distinguishing reversed conditional probabilities from two-way tables and tree diagrams",
        notYet:
          "Uses the grand total as the denominator for conditional questions or treats P(A | B) and P(B | A) as identical ratios.",
        partly:
          "Computes direct two-way table conditionals accurately, yet struggles to sum total-probability branches when inverting a tree diagram.",
        yes: "Selects the exact conditioning subgroup in tables and tree diagrams, computes both forward and reversed conditionals accurately, and explains how the denominator shifts.",
      },
    },
  },

  "aivo.math.11.derivative-as-limit": {
    materials:
      "secant-to-tangent slider strips, difference-quotient work mats, scientific calculators, and shrinking-interval tables",
    teach:
      "The average rate of change of f across [a, a + h] equals the secant slope [f(a + h) − f(a)] / h. Shrinking the step width h closer to 0 from both positive and negative sides pulls those secant lines toward the tangent line at x = a, defining the derivative f′(a) = lim(h→0) [f(a + h) − f(a)] / h. For f(x) = x² at a = 3, expanding [(3 + h)² − 9] / h gives (6h + h²) / h = 6 + h for h ≠ 0, so as h → 0 the secant slopes 6.1, 6.01, and 5.99 converge cleanly to the instantaneous slope f′(3) = 6.",
    guided: {
      prompt:
        "For f(x) = x² + 2x, compute the average rates of change over [2, 2 + h] for h = 0.5, h = 0.1, and h = 0.01, and determine the limiting instantaneous rate f′(2).",
      choices: [
        "8.5, 8.1, and 8.01, approaching the function output f(2) = 8",
        "6.5, 6.1, and 6.01, approaching the instantaneous slope f′(2) = 6",
        "4.5, 4.1, and 4.01, approaching the constant slope f′(2) = 4",
      ],
      correct: 1,
      hint: "Compute f(2) = 8 first, expand [f(2 + h) − 8] / h to 6 + h, and evaluate at h = 0.5, 0.1, and 0.01.",
    },
    practice: {
      prompt:
        "A smooth function satisfies g(4.9) = 11.41, g(4.99) = 11.9401, g(5) = 12, g(5.01) = 12.0601, and g(5.1) = 12.61. Use shrinking intervals on both sides of x = 5 to estimate g′(5).",
      choices: [
        "g′(5) ≈ 6, because secant slopes tighten from 5.9 and 6.1 to 5.99 and 6.01",
        "g′(5) ≈ 12, because nearby table outputs from both sides close in on 12",
        "g′(5) ≈ 0.06, because g(5.01) − g(5) equals 0.0601 over the narrowest step",
      ],
      correct: 0,
    },
    sort: {
      prompt:
        "For f(x) = 3x² anchored at a = 1 (where f(1) = 3), match each interval or limit expression to its exact slope value.",
      pairs: [
        ["Average rate on [1, 3] (h = 2)", "Slope = 12"],
        ["Average rate on [1, 2] (h = 1)", "Slope = 9"],
        ["Average rate on [1, 1.1] (h = 0.1)", "Slope = 6.3"],
        ["Limit as h → 0 of [f(1 + h) − f(1)] / h", "Slope = 6"],
      ],
    },
    check: {
      prompt:
        "Which difference-quotient limit defines f′(4) for f(x) = 5x² − 1, and what exact value does it produce?",
      choices: [
        "lim(h→0) [5(4 + h)² − 1] / h, evaluating to 79",
        "lim(h→0) [(5(4 + h)² − 1) − 79] / 4, evaluating to 20",
        "lim(h→0) [(5(4 + h)² − 1) − 79] / h, evaluating to 40",
      ],
      correct: 2,
    },
    reteach:
      "Treat the difference quotient [f(a + h) − f(a)] / h as 'tiny rise divided by tiny run'. Always expand the numerator completely, cancel the matching constant f(a) terms, factor out h from every remaining term, and divide out h before substituting h = 0. Computing one numeric secant slope with h = 0.01 and one with h = −0.01 provides an immediate arithmetic check on your symbolic limit.",
    transfer: {
      setting: "In a geothermal heat-transfer study",
      prompt:
        "A thermal probe's temperature (in °C) after t minutes follows T(t) = 20 + 4t². Use shrinking time intervals at t = 3 minutes to compute and interpret T′(3).",
      choices: [
        "56 °C, giving the total temperature reached by the probe at t = 3 minutes",
        "24 °C per minute, giving the instantaneous warming rate right at t = 3 minutes",
        "12 °C per minute, giving the average warming rate per minute across [0, 3]",
      ],
      correct: 1,
    },
    show: {
      prompt:
        "For p(x) = 2x² − 5x + 1, simplify the difference quotient [p(3 + h) − p(3)] / h for h ≠ 0 and take the limit as h → 0 to find p′(3).",
      choices: [
        "Quotient simplifies to 7 + 2h, yielding p′(3) = 7",
        "Quotient simplifies to 7 + h, yielding p′(3) = 8",
        "Quotient simplifies to 12 + 2h, yielding p′(3) = 12",
      ],
      correct: 0,
      rubric: {
        what: "computing average rates of change over shrinking intervals and evaluating the derivative as the limit of the difference quotient",
        notYet:
          "Confuses the function value f(a) with the slope f′(a) or drops the denominator h when taking the difference of outputs.",
        partly:
          "Computes numeric secant slopes accurately on small intervals, yet makes algebra sign errors when expanding and simplifying [f(a + h) − f(a)] / h.",
        yes: "Sets up and simplifies difference quotients algebraically and numerically over shrinking intervals and interprets the limiting derivative with accurate rate units.",
      },
    },
  },

  "aivo.math.11.describe-distributions": {
    materials:
      "dotplot and histogram data cards, 1.5 × IQR fence calculators, SOCS organizer mats, and marker strips",
    teach:
      "Describing a quantitative distribution thoroughly means addressing four features in context (SOCS): Shape (symmetric, right-skewed, left-skewed, unimodal, bimodal, or gaps), Outliers and unusual points, Center (median or mean), and Spread (IQR, standard deviation, or range). Because extreme values and long tails pull the mean and standard deviation toward the tail, skewed distributions or datasets with outliers are summarized best by the resistant median and IQR, while symmetric distributions without outliers suit the mean and standard deviation. Use the 1.5 × IQR rule—fences at Q₁ − 1.5(IQR) and Q₃ + 1.5(IQR)—to test suspected outliers quantitatively.",
    guided: {
      prompt:
        "A histogram of monthly household water usage (thousands of gallons) peaks near 5, stretches into a long right tail up to 24, and displays an isolated bar at 24. Which pair of summaries best represents its center and spread?",
      choices: [
        "Mean and standard deviation, because values in the right tail should shift the typical household",
        "Mode and full range, because the single isolated bar at 24 captures typical household spread",
        "Median and IQR, because right skew and the high outlier at 24 pull the mean and SD upward",
      ],
      correct: 2,
      hint: "Decide whether the distribution is symmetric or strongly skewed with an outlier, then pair it with resistant or non-resistant measures.",
    },
    practice: {
      prompt:
        "A dotplot of commute distances (miles) has Q₁ = 6, median = 9, Q₃ = 14, minimum = 2, and two high values at 25 and 28. Apply the 1.5 × IQR fence rule to identify any outliers.",
      choices: [
        "Both 25 and 28 are outliers because both lie more than 8 miles above Q₃ = 14",
        "Only 28 is an outlier because the upper fence is 14 + 1.5(8) = 26 miles",
        "Neither 25 nor 28 is an outlier because the upper fence is 14 + 1.5(14) = 35 miles",
      ],
      correct: 1,
    },
    sort: {
      prompt:
        "Match each quantitative display pattern to its accurate shape and mean-versus-median summary.",
      pairs: [
        ["Bell-shaped histogram peaking once at 70 with balanced tails", "Unimodal and symmetric; mean ≈ median"],
        ["Dotplot clustered near 12 with a long tail stretching to 45", "Right-skewed; mean > median"],
        ["Boxplot with a long left whisker and median close to Q₃", "Left-skewed; mean < median"],
        ["Histogram with distinct peaks at 40 and 80 separated by a gap", "Bimodal; two subgroups likely mixed"],
      ],
    },
    check: {
      prompt:
        "A histogram of exam completion times (minutes) is unimodal and roughly symmetric around 48 minutes, with no gaps or outliers and almost all values between 36 and 60 minutes. What holds for its center and summary choice?",
      choices: [
        "The mean sits near 48 minutes, so mean and standard deviation fit this shape well",
        "The mean must fall well below 48 minutes because unimodal peaks always pull the mean leftward",
        "Only median and IQR are acceptable because symmetric histograms always conceal high outliers",
      ],
      correct: 0,
    },
    reteach:
      "Name skewness after the direction of the long stretched tail, not the direction of the tall mound: a long tail pointing right means right-skewed (pulling mean above median), while a long tail pointing left means left-skewed (pulling mean below median). Before calling a point an outlier, compute IQR = Q₃ − Q₁, multiply by 1.5, and test the exact fences Q₁ − 1.5(IQR) and Q₃ + 1.5(IQR).",
    transfer: {
      setting: "In a municipal housing-affordability report",
      prompt:
        "Neighborhood home prices ($ thousands) show Q₁ = 240, median = 275, Q₃ = 320, and a single estate priced at 510. Which report summary applies SOCS and the outlier rule accurately?",
      choices: [
        "Symmetric around $275k with typical spread $80k; $510k sits inside the $560k upper fence",
        "Left-skewed with upper fence $440k and IQR $80k, placing the neighborhood mean below $275k",
        "Right-skewed with high outlier $510k (fence $440k), median $275k, and IQR $80k",
      ],
      correct: 2,
    },
    show: {
      prompt:
        "Tensile-strength readings (MPa) of 40 polymer strips have summary (41, 58, 61, 64, 67), with a wide gap between the minimum 41 and the next lowest reading 53. Classify the shape, check the lower fence, and select the best summary pair.",
      choices: [
        "Right-skewed with no outliers (lower fence 52 MPa); summarize with mean and range",
        "Left-skewed overall with a low outlier at 41 MPa (lower fence 49 MPa); summarize with median 61 MPa and IQR 6 MPa",
        "Symmetric with two low outliers at 41 and 53 MPa (lower fence 55 MPa); summarize with mean and standard deviation",
      ],
      correct: 1,
      rubric: {
        what: "describing shape, outliers, center, and spread in context and verifying outliers with the 1.5 × IQR rule",
        notYet:
          "Reverses right and left skewness, guesses outliers visually with no fence calculation, or skips context and units.",
        partly:
          "Identifies distribution shape and center correctly, yet miscomputes a 1.5 × IQR fence or pairs a skewed display with non-resistant summaries.",
        yes: "Integrates shape, 1.5 × IQR outlier checks, appropriate center, and matching spread cleanly in full contextual units.",
      },
    },
  },

  "aivo.math.11.design-random-samples": {
    materials:
      "random-digit tables, numbered roster slips, experimental-design flowcharts, and scope-of-inference decision matrices",
    teach:
      "Data-collection design governs what conclusions a study can legitimately support. In a simple random sample (SRS), every distinct subset of size n from the population has an equal chance of selection—for instance, numbering all N roster members from 1 to N and selecting n unique integers via a random generator—which curbs selection bias and enables generalizing to the population. In a randomized experiment, randomly assigning subjects to treatments (alongside a control group and blinding where feasible) balances confounding variables across groups on average, supporting cause-and-effect inference. Observational studies, even with random sampling, show association rather than causation.",
    guided: {
      prompt:
        "A high school of 1,200 students needs an SRS of 60 students to estimate support for a shifted bell schedule. Which procedure creates a valid simple random sample?",
      choices: [
        "Number the 1,200-student roster 0001–1200 and randomly draw 60 unique integers",
        "Interview the first 60 students who walk through the main entrance before homeroom starts",
        "Post an open online survey link in the school newsletter and tabulate the first 60 submissions",
      ],
      correct: 0,
      hint: "An SRS gives every group of 60 students in the entire school an equal probability of being chosen.",
    },
    practice: {
      prompt:
        "Researchers recruit 80 volunteer algebra students, randomly assign 40 to a new tutoring app and 40 to standard review, and observe a statistically significant score gain for the app group. What scope of inference is justified?",
      choices: [
        "Generalize the gain to all high-school students nationwide, while avoiding any cause-and-effect claim",
        "Infer that the app caused higher scores for students like these volunteers, without generalizing broadly",
        "Claim neither causation nor generalization because volunteer cohorts cannot be randomly assigned",
      ],
      correct: 1,
    },
    sort: {
      prompt:
        "Match each sampling or experimental feature to the statistical bias or design principle it demonstrates.",
      pairs: [
        ["Voluntary call-in poll on a local talk-radio broadcast", "Voluntary response bias (strong views dominate)"],
        ["Surveying only landline directories to study young adults", "Undercoverage bias (cell-only adults excluded)"],
        ["Randomly assigning patients to active medicine vs placebo", "Randomized controlled experiment (supports causation)"],
        ["Grouping test plots by sunlight zone before randomizing", "Randomized block design (controls sunlight spread)"],
      ],
    },
    check: {
      prompt:
        "Why does random assignment in a controlled experiment justify a cause-and-effect conclusion when treatment and control outcomes differ clearly?",
      choices: [
        "It guarantees that the experimental subjects mirror the demographic makeup of the entire country",
        "It forces both treatment groups to start with identical individual scores on every background trait",
        "It balances confounders across groups on average, leaving treatment or chance to explain gaps",
      ],
      correct: 2,
    },
    reteach:
      "Separate the two jobs of randomness into two columns. Random Selection (how units enter the study) removes selection bias and unlocks generalization to the sampled population. Random Assignment (how units enter treatment groups) balances lurking confounders and unlocks cause-and-effect claims. Check which boxes a study actually ticks before writing any conclusion: only studies using both support both broad generalization and causation.",
    transfer: {
      setting: "In a hospital sleep-quality study",
      prompt:
        "A clinic plans to test whether warm ambient lighting lowers nighttime anxiety among 60 cardiac patients, knowing that age bracket (under 65 vs 65+) strongly influences sleep. Which design controls for age while supporting causal inference?",
      choices: [
        "Assign all patients under 65 to warm lighting and all patients 65+ to standard lighting to avoid overlap",
        "Allow each patient to choose whichever lighting feels relaxing and compare anxiety scores the next morning",
        "Divide patients into two age blocks, then randomly assign half within each block to warm vs standard lighting",
      ],
      correct: 2,
    },
    show: {
      prompt:
        "A city randomly samples 400 residents from its voter registry (320 reply) and finds that commuters who bike to work report lower stress than drivers. What are the proper scope-of-inference limits and main bias risks?",
      choices: [
        "Shows an association generalizable at best to registered voters, with 20% nonresponse risk and no causal proof",
        "Proves biking causes lower stress across all city residents because the sample of 400 was selected at random",
        "Eliminates undercoverage and nonresponse bias because 320 returned surveys exceed the large-sample threshold",
      ],
      correct: 0,
      rubric: {
        what: "designing simple random samples and randomized experiments and matching design features to valid scope of inference",
        notYet:
          "Treats convenience or voluntary polls as random samples or claims observational associations prove cause and effect.",
        partly:
          "Designs a valid SRS or randomized assignment correctly, yet blurs random selection with random assignment when stating conclusions.",
        yes: "Specifies valid SRS and randomized/blocked experimental designs, identifies bias sources clearly, and states exact causal and generalization limits.",
      },
    },
  },

  "aivo.math.11.discrete-random-variables": {
    materials:
      "probability-distribution table cards, variance worksheet templates, scientific calculators, and long-run average diagrams",
    teach:
      "A discrete random variable X pairs each countable numerical outcome xᵢ with probability pᵢ satisfying 0 ≤ pᵢ ≤ 1 and Σpᵢ = 1. Its expected value (mean) is the probability-weighted sum μ_X = E(X) = Σxᵢ·pᵢ, which predicts the long-run average over many independent trials even when μ_X is not a single attainable value. Variance is σ_X² = Σ(xᵢ − μ_X)²·pᵢ, and standard deviation σ_X = √(σ_X²) measures how far single outcomes typically vary from μ_X in the original units of X.",
    guided: {
      prompt:
        "A café models extra espresso shots X ordered per drink as P(X = 0) = 0.50, P(X = 1) = 0.30, and P(X = 2) = 0.20. Calculate the expected value μ_X.",
      choices: [
        "1.00 shot, averaging the three listed outcomes 0, 1, and 2 with equal weight",
        "0.70 shots, weighting outcomes by probability: 0(0.50) + 1(0.30) + 2(0.20)",
        "0.50 shots, choosing the single shot count with the largest table probability",
      ],
      correct: 1,
      hint: "Multiply each shot count x by its own probability p, then add all three products together.",
    },
    practice: {
      prompt:
        "A drone courier models packages dropped per stop Y as P(Y = 1) = 0.32, P(Y = 2) = 0.36, and P(Y = 3) = 0.32, with mean μ_Y = 2.00 packages. Calculate the exact standard deviation σ_Y.",
      choices: [
        "0.64 packages, reporting the weighted sum of squared deviations directly",
        "1.00 package, taking the distance between the outer values 1 and 3 and the mean 2",
        "0.80 packages, taking the square root of the weighted variance 0.64",
      ],
      correct: 2,
    },
    sort: {
      prompt:
        "A phone-screen warranty has payout W (in dollars) with P(W = 0) = 0.80, P(W = 100) = 0.15, and P(W = 200) = 0.05. Match each distribution summary to its exact value.",
      pairs: [
        ["Sum of all probabilities Σpᵢ", "1.00"],
        ["Chance of any payout P(W ≥ 100)", "0.20"],
        ["Expected payout μ_W", "$25.00"],
        ["Standard deviation σ_W", "About $53.62"],
      ],
    },
    check: {
      prompt:
        "A bike-share station models hourly rentals R with μ_R = 4.2 bikes and σ_R = 1.5 bikes. Which statement interprets μ_R = 4.2 accurately?",
      choices: [
        "Over many independent hours, average rentals approach 4.2 bikes per hour",
        "In every single operating hour, the kiosk must rent out either 4 bikes or 5 bikes",
        "The most frequent single-hour rental count at the station is exactly 4.2 bikes",
      ],
      correct: 0,
    },
    reteach:
      "Lay out four neat columns: x, p, x·p, and (x − μ)²·p. Confirm first that the p column totals 1.00. Sum the x·p column to obtain the long-run mean μ. Then subtract μ from each x, square that deviation, multiply by its weight p, add the fourth column to obtain variance σ², and take the square root so σ carries the same physical units as x.",
    transfer: {
      setting: "In a hospital triage staffing review",
      prompt:
        "An urgent-care center models ambulance arrivals A per night shift as P(A = 0) = 0.20, P(A = 1) = 0.40, P(A = 2) = 0.30, and P(A = 3) = 0.10. Find both μ_A and σ_A.",
      choices: [
        "μ_A = 1.30 arrivals and σ_A = 0.90 arrivals per shift",
        "μ_A = 1.50 arrivals and σ_A = 0.81 arrivals per shift",
        "μ_A = 1.30 arrivals and σ_A = 0.81 arrivals per shift",
      ],
      correct: 0,
    },
    show: {
      prompt:
        "A charity raffle ticket costs $5 and has payout V modeled by P(V = 0) = 0.85, P(V = 20) = 0.10, and P(V = 50) = 0.05. Compute the buyer's expected net gain E(V − 5) and interpret it in context.",
      choices: [
        "+$4.50 per ticket, meaning buyers gain $4.50 on average after purchasing a ticket",
        "−$0.50 per ticket, meaning buyers lose $0.50 per ticket on average over many tickets",
        "+$18.33 per ticket, averaging the three payout amounts before subtracting the $5 cost",
      ],
      correct: 1,
      rubric: {
        what: "calculating and interpreting the expected value and standard deviation of a discrete random variable",
        notYet:
          "Averages outcomes without weighting by probabilities, stops at variance instead of taking the square root, or predicts μ as a guaranteed single outcome.",
        partly:
          "Computes expected value accurately, yet makes squaring or square-root errors in σ_X or omits long-run wording in contextual interpretations.",
        yes: "Computes exact probability-weighted means, variances, and standard deviations and interprets long-run averages and typical variation clearly in context.",
      },
    },
  },

  "aivo.math.11.estimate-limits": {
    materials:
      "two-sided approach tables, piecewise graph overlays, zoom-window graphing tools, and limit-notation reference cards",
    teach:
      "The two-sided limit lim(x→c) f(x) = L asks what single finite y-value the outputs f(x) approach as x nears c from both the left (x → c⁻) and the right (x → c⁺), completely independent of what happens at x = c itself. A two-sided limit exists if and only if both one-sided limits exist as finite numbers and agree: lim(x→c⁻) f(x) = lim(x→c⁺) f(x) = L. Whenever the two sides head toward different heights, climb unboundedly toward ±∞, or oscillate without settling, the two-sided limit does not exist (DNE).",
    guided: {
      prompt:
        "A table around x = 3 records f(2.9) = 4.81, f(2.99) = 4.9801, f(2.999) = 4.9980, f(3.001) = 5.0020, f(3.01) = 5.0201, f(3.1) = 5.21, and f(3) = 9. What is lim(x→3) f(x)?",
      choices: [
        "9, because the plotted function value right at x = 3 equals 9",
        "Does not exist, because f(3) = 9 disagrees with the nearby outputs",
        "5, because outputs from both left and right close in on height 5",
      ],
      correct: 2,
      hint: "Ignore the row at x = 3 itself and check what single number the outputs approach from 2.999 and 3.001.",
    },
    practice: {
      prompt:
        "For the piecewise rule g(x) = x + 4 when x < 2 and g(x) = 10 − x when x ≥ 2, find both one-sided limits at x = 2 and determine lim(x→2) g(x).",
      choices: [
        "Left limit is 6 and right limit is 8, so the two-sided limit at x = 2 does not exist",
        "Left limit is 6 and right limit is 8, so the two-sided limit equals their midpoint 7",
        "Both one-sided limits equal 8 because the closed endpoint at x = 2 belongs to 10 − x",
      ],
      correct: 0,
    },
    sort: {
      prompt:
        "Match each numerical or graphical behavior near x = 0 to the exact verdict on lim(x→0) f(x).",
      pairs: [
        ["f(−0.01) = 2.99, f(0.01) = 3.01, f(0) undefined", "Limit equals 3"],
        ["f(x) = |x| / x equals −1 for x < 0 and +1 for x > 0", "DNE due to unequal one-sided limits"],
        ["f(x) = 1 / x² reaches 10,000 at x = ±0.01", "DNE due to unbounded growth (+∞)"],
        ["f(x) = sin(1/x) swings endlessly between −1 and +1", "DNE due to persistent oscillation"],
      ],
    },
    check: {
      prompt:
        "For f(x) = (x − 4) / (√x − 2), a table gives f(3.99) ≈ 3.9975, f(3.999) ≈ 3.99975, f(4.001) ≈ 4.00025, and f(4.01) ≈ 4.0025. What is lim(x→4) f(x)?",
      choices: [
        "Does not exist, because direct substitution at x = 4 yields the form 0/0",
        "4, because both sides approach 4 and factoring (x − 4) gives √x + 2",
        "2, because evaluating √4 leaves 2 after removing the numerator zero",
      ],
      correct: 1,
    },
    reteach:
      "Place a narrow bookmark directly over x = c so the solid dot or missing hole at c never hijacks your reading. Trace along the curve from the left toward the bookmark to record lim(x→c⁻) f(x), then trace from the right to record lim(x→c⁺) f(x). If both sides converge on one finite y-value L, the two-sided limit is L; if they diverge to different heights, shoot to ±∞, or keep oscillating, write DNE.",
    transfer: {
      setting: "In an electrical-circuit relay check",
      prompt:
        "Current in a circuit approaches 1.5 A as time t → 2⁻ seconds before a switch closes, and approaches 4.0 A as t → 2⁺ seconds immediately afterward. What is true about the limits at t = 2 seconds?",
      choices: [
        "The two-sided limit equals 2.75 A, halfway between the pre-switch and post-switch currents",
        "Both one-sided limits exist (1.5 A left, 4.0 A right), while the two-sided limit does not exist",
        "Neither one-sided limit exists because the relay changes state precisely at t = 2 seconds",
      ],
      correct: 1,
    },
    show: {
      prompt:
        "A function is defined by h(x) = (x² − 25) / (x − 5) for x ≠ 5 and h(5) = 2. Determine lim(x→5⁻) h(x), lim(x→5⁺) h(x), and lim(x→5) h(x).",
      choices: [
        "Left limit is 10, right limit is 10, and two-sided limit is 2 because h(5) = 2 overrides them",
        "Left limit is 5, right limit is 5, and two-sided limit does not exist due to zero in the denominator",
        "Left limit is 10, right limit is 10, and two-sided limit is 10 regardless of h(5) = 2",
      ],
      correct: 2,
      rubric: {
        what: "estimating two-sided and one-sided limits from tables and graphs and diagnosing limits that do not exist",
        notYet:
          "Substitutes f(c) as the limit when a hole or displaced dot exists, or averages mismatched one-sided limits.",
        partly:
          "Reads smooth limits from tables accurately, yet misclassifies removable 0/0 expressions or forgets to check both sides separately.",
        yes: "Distinguishes left, right, and two-sided limits accurately from tables, graphs, and algebraic forms, identifying DNE causes clearly.",
      },
    },
  },

  "aivo.math.11.fit-regression-line": {
    materials:
      "paired scatterplot sheets, regression-output summary cards, residual strips, and LSRL interpretation frames",
    teach:
      "The least-squares regression line (LSRL) ŷ = a + bx is the unique straight line minimizing the sum of squared vertical residuals Σ(yᵢ − ŷᵢ)². Its slope b = r·(s_y / s_x) gives the predicted change in y for each 1-unit increase in x—always stated with prediction language ('predicted' or 'on average', not causal claims)—and its y-intercept a = ȳ − b·x̄ predicts y when x = 0, which is meaningful only when x = 0 lies near the observed range. Correlation r ∈ [−1, 1] quantifies direction and linear strength, while r² gives the proportion of variation in y accounted for by the linear model with x.",
    guided: {
      prompt:
        "Regression output fits ŷ = 42 + 0.85x for delivery cost y (dollars) against distance x (miles, observed 10 to 120 miles), with r = 0.92. Interpret the slope 0.85 in context.",
      choices: [
        "Each additional mile driven corresponds to a predicted $0.85 increase in delivery cost",
        "Each additional dollar of delivery cost causes the van to cover 0.85 more miles",
        "Every route starts at a $0.85 base fee and increases by $42 per additional mile",
      ],
      correct: 0,
      hint: "Slope attaches to the x-variable (miles) and predicts how many y-units (dollars) change per 1-mile increase.",
    },
    practice: {
      prompt:
        "Paired study records give x̄ = 4.0 hours, s_x = 1.5 hours, ȳ = 76 points, s_y = 9.0 points, and correlation r = 0.80. Compute the LSRL slope b and y-intercept a.",
      choices: [
        "Slope b = 0.13 points/hour and y-intercept a = 75.48 points, giving ŷ = 75.48 + 0.13x",
        "Slope b = 6.0 points/hour and y-intercept a = 52.0 points, giving ŷ = 52.0 + 6.0x",
        "Slope b = 4.8 points/hour and y-intercept a = 56.8 points, giving ŷ = 56.8 + 4.8x",
      ],
      correct: 2,
    },
    sort: {
      prompt:
        "For apartment area x (500–1400 sq ft) and monthly rent ŷ = 350 + 1.40x with r = 0.80, match each regression quantity to its contextual interpretation.",
      pairs: [
        ["Slope b = 1.40", "Predicted rent rises $1.40 per extra square foot"],
        ["Intercept a = 350", "Predicted rent at 0 sq ft (extrapolation outside data)"],
        ["Correlation r = 0.80", "Strong positive linear association between area and rent"],
        ["Determination r² = 0.64", "64% of rent variation is explained by the linear model"],
      ],
    },
    check: {
      prompt:
        "Using ŷ = 18 + 2.4x for crop yield y (kg/plot) on fertilizer x (0–10 kg), an observed plot given 5 kg of fertilizer yielded 27 kg. Compute the residual y − ŷ and interpret its sign.",
      choices: [
        "+3 kg, meaning the observed yield rose 3 kg above the model's prediction",
        "−3 kg, meaning the observed yield of 27 kg fell 3 kg below the predicted 30 kg",
        "−3 kg, meaning the entire regression line must shift down by 3 kg at every input",
      ],
      correct: 1,
    },
    reteach:
      "Anchor every LSRL calculation to two landmarks: the line always passes through (x̄, ȳ), and slope b = r·(s_y / s_x) puts y-units in the numerator over x-units in the denominator. Always write 'residual = observed − predicted' (y − ŷ) so a negative residual clearly signals an actual value lying below the line. Before trusting a prediction at x = 0 or far beyond the scatterplot, verify whether you are interpolating inside the data or extrapolating outside it.",
    transfer: {
      setting: "In a sports-biomechanics lab",
      prompt:
        "A regression of sprint time (seconds) on leg-power index (watts/kg, observed from 12 to 24) yields ŷ = 14.8 − 0.15x with r = −0.85. What does r = −0.85 indicate, and why is predicting at Power = 0 unreliable?",
      choices: [
        "Weak negative linear link; Power = 0 is reliable because 14.8 seconds is a realistic sprint finish",
        "Strong negative linear link; Power = 0 is severe extrapolation far outside the 12–24 observed range",
        "Causal proof that power training cuts sprint time; Power = 0 represents an untrained baseline runner",
      ],
      correct: 1,
    },
    show: {
      prompt:
        "Paired records of thermostat setting x (°F, spanning 64–74 °F) and daily heating gas y (therms) yield x̄ = 68, s_x = 2.5, ȳ = 5.4, s_y = 1.0, and r = 0.90. Compute the LSRL, predict daily gas at 70 °F, and interpret r².",
      choices: [
        "ŷ = −19.08 + 0.36x; predicts 6.12 therms at 70 °F; 90% of gas-use variation is explained",
        "ŷ = 5.4 + 0.36x; predicts 30.6 therms at 70 °F; 81% of gas-use variation is explained",
        "ŷ = −19.08 + 0.36x; predicts 6.12 therms at 70 °F; 81% of gas-use variation is explained",
      ],
      correct: 2,
      rubric: {
        what: "fitting least-squares regression lines from summary statistics or output and interpreting slope, intercept, residuals, r, and r² in context",
        notYet:
          "Inverts s_x / s_y when finding slope, treats correlation r directly as the percentage of variation explained, or uses causal wording.",
        partly:
          "Computes b and a accurately, yet omits prediction qualifiers, misreads residual sign, or applies the y-intercept outside the data range.",
        yes: "Computes exact LSRL equations, predictions, residuals, and r² values while interpreting slope, intercept, correlation, and extrapolation accurately in context.",
      },
    },
  },

  "aivo.math.11.product-quotient-chain": {
    materials:
      "function-structure decomposition cards, product-quotient-chain templates, inner/outer color highlighters, and derivative check sheets",
    teach:
      "Inspect how a formula's pieces combine before taking a single derivative. For a product u·v, apply (u·v)′ = u′v + uv′; never multiply derivatives directly. For a quotient u / v, apply (u / v)′ = (u′v − uv′) / v², keeping the numerator subtraction order exact. For a composite function f(g(x)) where one rule sits inside another, apply the chain rule d/dx[f(g(x))] = f′(g(x))·g′(x): differentiate the outer shell with the inner expression untouched, then multiply by the inner derivative. For example, d/dx[(3x² + 1)⁴] = 4(3x² + 1)³·6x = 24x(3x² + 1)³.",
    guided: {
      prompt:
        "Differentiate f(x) = x³·sin(x) (with x in radians) using the product rule. Which expression equals f′(x)?",
      choices: [
        "3x²·cos(x), multiplying the two individual derivatives together",
        "3x²·sin(x) + x³·cos(x), adding u′v and uv′ from the product rule",
        "3x²·sin(x) − x³·cos(x), subtracting uv′ from u′v in the product rule",
      ],
      correct: 1,
      hint: "Label u = x³ and v = sin(x), find u′ and v′, then assemble u′v + uv′.",
    },
    practice: {
      prompt:
        "Apply the chain rule to differentiate the composite function g(x) = cos(4x² − 5), with angle measured in radians.",
      choices: [
        "−8x·sin(4x² − 5)",
        "−sin(4x² − 5)",
        "8x·sin(4x² − 5)",
      ],
      correct: 0,
    },
    sort: {
      prompt:
        "Match each combined or composite function (with angles in radians) to its primary differentiation rule and exact derivative.",
      pairs: [
        ["h(x) = (2x + 3)⁵", "Chain rule: 10(2x + 3)⁴"],
        ["p(x) = x²·cos(x)", "Product rule: 2x·cos(x) − x²·sin(x)"],
        ["q(x) = (x + 1) / (x − 2)", "Quotient rule: −3 / (x − 2)²"],
        ["r(x) = sin(3x)", "Chain rule: 3cos(3x)"],
      ],
    },
    check: {
      prompt:
        "Apply the quotient rule to differentiate k(x) = (3x − 2) / (x + 4) and simplify the numerator completely.",
      choices: [
        "10 / (x + 4)², simplifying (3x + 12 − 3x − 2) / (x + 4)²",
        "−14 / (x + 4)², simplifying [(3x − 2)(1) − 3(x + 4)] / (x + 4)²",
        "14 / (x + 4)², simplifying [3(x + 4) − (3x − 2)(1)] / (x + 4)²",
      ],
      correct: 2,
    },
    reteach:
      "Ask one structural question before writing a derivative: 'If I plug in x = 2, which operation do I execute last?' Multiplication last signals the product rule; division last signals the quotient rule; applying an outer shell like a power or trig function to an expression signals the chain rule. Write a quick side box listing u, u′, v, v′ (or outer and inner parts) and wrap subtracted products in parentheses so signs stay intact.",
    transfer: {
      setting: "In a chemical reaction-rate lab",
      prompt:
        "A catalyst's efficiency is modeled by E(t) = 5t / (t² + 1) for t ≥ 0 minutes. Apply the quotient rule to evaluate the instantaneous rate of change E′(2).",
      choices: [
        "+1.0 units/min, evaluating (5 + 5t²) / (t² + 1)² at t = 2",
        "+0.6 units/min, evaluating (5t² − 5) / (t² + 1)² at t = 2",
        "−0.6 units/min, evaluating (5 − 5t²) / (t² + 1)² at t = 2",
      ],
      correct: 2,
    },
    show: {
      prompt:
        "Given f(2) = 3, f′(2) = −4, g(2) = 5, g′(2) = 2, and f′(5) = 6, compute both the product derivative (f·g)′(2) and the composite derivative (f ∘ g)′(2).",
      choices: [
        "(f·g)′(2) = −14 and (f ∘ g)′(2) = 12",
        "(f·g)′(2) = −8 and (f ∘ g)′(2) = −8",
        "(f·g)′(2) = −14 and (f ∘ g)′(2) = 30",
      ],
      correct: 0,
      rubric: {
        what: "selecting and applying the product, quotient, and chain rules to symbolic and tabular combined functions",
        notYet:
          "Differentiates factors separately in products or quotients, or drops the inner-derivative factor g′(x) in composite functions.",
        partly:
          "Selects the correct rule structure, yet reverses the quotient numerator subtraction or evaluates f′ at x instead of g(x) in chain-rule tables.",
        yes: "Identifies outer structure accurately and executes the product, quotient, and chain rules cleanly on both algebraic formulas and value tables.",
      },
    },
  },

  "aivo.math.11.tangent-line-equation": {
    materials:
      "point-slope line templates, curve-and-tangent coordinate grids, graphing calculators, and local-linearization check cards",
    teach:
      "The tangent line to y = f(x) at x = a is the straight line pinned to the point (a, f(a)) with numerical slope m = f′(a). In point-slope form, it reads y − f(a) = f′(a)·(x − a), or L(x) = f(a) + f′(a)·(x − a). Always evaluate f′(a) at the specific number a so the slope is a fixed constant—never leave the variable formula f′(x) in the slope slot. Close to x = a, the tangent line stays tightly aligned with the curve and provides an accurate linear estimate of nearby function values.",
    guided: {
      prompt:
        "Find the slope-intercept equation of the line tangent to f(x) = x² − 4x + 7 at x = 3.",
      choices: [
        "y = 4x − 8, using the curve height f(3) = 4 as the tangent slope",
        "y = (2x − 4)(x − 3) + 4, keeping the derivative formula inside the slope slot",
        "y = 2x − 2, passing through (3, 4) with numerical slope f′(3) = 2",
      ],
      correct: 2,
      hint: "Evaluate f(3) for the y-coordinate, differentiate to find f′(3) for the constant slope, then simplify y − f(3) = f′(3)(x − 3).",
    },
    practice: {
      prompt:
        "Write the linear equation y = mx + b that shares both point and instantaneous slope with g(x) = x³ − 3x² + 5 at x = 1.",
      choices: [
        "y = −3x + 3, assigning g(1) = 3 directly as the y-intercept",
        "y = −3x + 6, simplifying y − 3 = −3(x − 1)",
        "y = 3x, simplifying y − 3 = 3(x − 1)",
      ],
      correct: 1,
    },
    sort: {
      prompt:
        "Match each curve and tangency x-coordinate (with angles in radians) to its exact tangent-line equation.",
      pairs: [
        ["y = x² at x = 4", "y = 8x − 16"],
        ["y = x³ at x = −1", "y = 3x + 2"],
        ["y = 2sin(x) + 1 at x = 0", "y = 2x + 1"],
        ["y = 4 / x at x = 2", "y = −x + 4"],
      ],
    },
    check: {
      prompt:
        "A smooth curve satisfies h(5) = 12 and h′(5) = −2. Use the tangent line anchored at x = 5 to approximate h(5.3).",
      choices: [
        "11.4, evaluating L(5.3) = 12 − 2(5.3 − 5)",
        "12.6, evaluating L(5.3) = 12 + 2(5.3 − 5)",
        "1.4, evaluating L(5.3) = 12 − 2(5.3)",
      ],
      correct: 0,
    },
    reteach:
      "Collect exactly three concrete numbers before building a tangent line: the anchor a, the point height f(a) from the original function, and the numerical slope m = f′(a) from the derivative. Place all three into y − f(a) = m(x − a) before rewriting into y = mx + b. Run a fast verification by substituting x = a into your final line: it must output y = f(a) exactly.",
    transfer: {
      setting: "In a bridge-arch CAD inspection",
      prompt:
        "A parabolic arch has height H(x) = −0.25x² + 3x + 2 meters at horizontal distance x meters from the left pier. Find the equation of the straight support cable tangent to the arch at x = 2 meters.",
      choices: [
        "y = 2x + 3, anchored at (2, 7) with slope H′(2) = 2",
        "y = 2x + 7, anchored at intercept 7 with slope H′(2) = 2",
        "y = 2.5x + 2, anchored at (0, 2) with slope 2.5",
      ],
      correct: 0,
    },
    show: {
      prompt:
        "Find the tangent line to f(x) = 2x³ − 4cos(x) + 3sin(x) (with x in radians) at x = 0, and use that tangent line to estimate f(0.2).",
      choices: [
        "Tangent line y = 4x − 3, giving linear estimate f(0.2) ≈ −2.2",
        "Tangent line y = 3x − 4, giving linear estimate f(0.2) ≈ −3.4",
        "Tangent line y = −3x − 4, giving linear estimate f(0.2) ≈ −4.6",
      ],
      correct: 1,
      rubric: {
        what: "constructing tangent-line equations from f(a) and f′(a) and applying them for local linear approximation",
        notYet:
          "Uses f′(x) as a non-constant slope expression, swaps f(a) and f′(a), or drops (x − a) when writing the line.",
        partly:
          "Finds f(a) and f′(a) accurately, yet makes arithmetic sign errors when simplifying to slope-intercept form or approximating nearby values.",
        yes: "Evaluates the anchor point and numerical derivative accurately, writes exact point-slope and slope-intercept tangent lines, and computes nearby linear estimates cleanly.",
      },
    },
  },

  // =========================================================================
  // GRADE 12 — CALCULUS & AP STATISTICS (12 skills)
  // =========================================================================

  "aivo.math.12.chi-square-association": {
    materials:
      "two-way observed-and-expected count grids, chi-square critical-value tables, degrees-of-freedom cards, and scientific calculators",
    teach:
      "A chi-square test of independence (association) examines whether two categorical variables are related within one sampled population. Under the null hypothesis H₀ of no association, each cell's expected count equals E = (row total × column total) / grand total, with inference conditions requiring random sampling, independence (10% check), and every expected cell count E ≥ 5. The test statistic sums standardized squared deviations across all cells, χ² = Σ (O − E)² / E, evaluated on a right-skewed chi-square curve with df = (r − 1)(c − 1). When the upper-tail p-value falls below α, we reject H₀ and conclude convincing evidence of an association between the two variables.",
    guided: {
      prompt:
        "A random survey of 200 commuters classifies pass type (120 Monthly, 80 Single-Ride) against satisfaction (150 Satisfied, 50 Unsatisfied). Compute the expected count for (Monthly, Satisfied) under independence and state df.",
      choices: [
        "Expected count = 90 commuters with df = 1",
        "Expected count = 50 commuters with df = 3",
        "Expected count = 135 commuters with df = 2",
      ],
      correct: 0,
      hint: "Multiply the Monthly row total (120) by the Satisfied column total (150), divide by 200, and use df = (r − 1)(c − 1).",
    },
    practice: {
      prompt:
        "A 2 × 2 table of 100 students (50 Study Group, 50 Solo; 60 Passed, 40 Retake) observes 36 Study-Pass, 14 Study-Retake, 24 Solo-Pass, and 26 Solo-Retake. Compute the exact χ² test statistic.",
      choices: [
        "χ² = 0.00, because the positive and negative differences (O − E) cancel to zero",
        "χ² = 6.00, summing 36/30 + 36/20 + 36/30 + 36/20 across all four cells",
        "χ² = 3.00, summing (O − E)² / E across the two Study-Group cells 36/30 + 36/20",
      ],
      correct: 1,
    },
    sort: {
      prompt:
        "Match each feature of a chi-square test of association on a 3 × 4 two-way table to its exact rule or formula.",
      pairs: [
        ["Degrees of freedom df", "(3 − 1)(4 − 1) = 6"],
        ["Large-counts condition", "Every expected cell count must be at least 5"],
        ["Null hypothesis H₀", "The two categorical variables are independent"],
        ["p-value tail direction", "Always the upper (right) tail above χ²"],
      ],
    },
    check: {
      prompt:
        "A 3 × 2 chi-square test on a random sample of 300 voters tests whether age group is associated with transit-bond support at α = 0.05. All expected counts exceed 25, with χ² = 8.42, df = 2, and p-value = 0.0148. Which conclusion is valid?",
      choices: [
        "Fail to reject H₀ because p = 0.0148 is too small to establish a population association",
        "Reject H₀ and conclude that getting older directly causes voters to alter their bond vote",
        "Reject H₀ (0.0148 < 0.05); convincing evidence links age group and bond support",
      ],
      correct: 2,
    },
    reteach:
      "Build an expected-count mirror table before touching the χ² formula: compute E = (row total × col total) / n for every cell and check both that every E ≥ 5 and that expected margins match observed margins. Next evaluate (O − E)² / E cell by cell—every contribution is nonnegative—and sum them with df = (r − 1)(c − 1). Remember that an observational chi-square test establishes association between categories, never causation.",
    transfer: {
      setting: "In a hospital clinical-intake audit",
      prompt:
        "An analyst tests whether insurance category (3 types) is associated with follow-up attendance (2 outcomes) in a random sample of 120 patients. One cell has expected count 3.2 while the other five expected counts exceed 12. What condition verdict applies?",
      choices: [
        "Large-counts condition is violated because one expected count (3.2) is below 5",
        "All conditions hold because five of six expected counts exceed 5 and n = 120 is large",
        "The test proceeds at df = 1 after excluding the category whose expected cell is 3.2",
      ],
      correct: 0,
    },
    show: {
      prompt:
        "A random sample of 150 shoppers cross-tabulates store branch (90 North, 60 South) and bag choice (100 Reusable, 50 Paper): observed counts are 66 North-Reusable, 24 North-Paper, 34 South-Reusable, and 26 South-Paper. Compute expected counts, χ², and the decision at α = 0.05 (critical value 3.841 for df = 1).",
      choices: [
        "Expected 60, 30, 40, 20; χ² = 2.25 < 3.841; do not reject H₀ at α = 0.05 (no association)",
        "Expected 60, 30, 40, 20; χ² = 4.50 > 3.841; reject H₀ (branch and bag choice associated)",
        "Expected 75, 75, 75, 75; χ² = 4.50 > 3.841; conclude store branch causes reusable-bag use",
      ],
      correct: 1,
      rubric: {
        what: "computing expected counts, checking large-counts conditions, calculating χ² and df, and stating association conclusions in context",
        notYet:
          "Treats all cells as having equal expected counts, checks observed counts rather than expected counts for the ≥ 5 rule, or claims causation from an observational table.",
        partly:
          "Computes expected counts and df accurately, yet makes arithmetic slips in Σ(O − E)² / E or omits a contextual association statement.",
        yes: "Verifies all expected counts ≥ 5, computes exact χ² and df = (r − 1)(c − 1), and states an accurate p-value decision in context.",
      },
    },
  },

  "aivo.math.12.construct-confidence-intervals": {
    materials:
      "confidence-interval formula cards, z* and t* critical-value tables, condition-verification checklists, and scientific calculators",
    teach:
      "A confidence interval brackets an unknown population parameter (p or μ) using the structure point estimate ± critical value × standard error. For a single proportion, compute p̂ ± z*·√[p̂(1 − p̂) / n] after verifying Random sampling, the 10% check (n ≤ 0.10N), and Large Counts (n·p̂ ≥ 10 and n(1 − p̂) ≥ 10). For a single mean, compute x̄ ± t*_(n−1)·(s / √n) after verifying Random, 10%, and Normal/Large Sample (n ≥ 30 or a roughly symmetric sample free of strong skew and outliers). Interpret a 95% interval as capturing the true population parameter with 95% confidence—never as a probability statement about individual observations or future sample statistics.",
    guided: {
      prompt:
        "A random sample of 400 residents from a city of 50,000 finds 256 support protected bike lanes (p̂ = 0.64). Using z* = 1.96, construct the 95% confidence interval for the population proportion p.",
      choices: [
        "(0.616, 0.664), applying one standard error 0.024 around p̂ = 0.64",
        "(0.593, 0.687), computing 0.64 ± 1.96(0.024) after verifying all conditions",
        "(0.546, 0.734), computing 0.64 ± 1.96(0.048) using standard error 0.048",
      ],
      correct: 1,
      hint: "Compute SE = √[0.64(0.36) / 400] = 0.024, multiply by z* = 1.96, and add/subtract that margin from 0.64.",
    },
    practice: {
      prompt:
        "A lab randomly inspects 36 ceramic tiles from a lot of 2,000, obtaining mean thickness x̄ = 8.40 mm and s = 0.60 mm with mild skew and no outliers. Using t*_35 = 2.030, build the 95% confidence interval for true mean thickness μ.",
      choices: [
        "(7.182, 9.618) mm, computing 8.40 ± 2.030(0.60)",
        "(8.300, 8.500) mm, computing 8.40 ± 0.100",
        "(8.197, 8.603) mm, computing 8.40 ± 2.030(0.60 / √36)",
      ],
      correct: 2,
    },
    sort: {
      prompt:
        "Match each adjustment or diagnostic check to its exact role in confidence-interval construction.",
      pairs: [
        ["Raising confidence level from 90% to 99%", "Produces a wider interval (larger critical value)"],
        ["Quadrupling sample size from n to 4n", "Cuts the margin of error exactly in half"],
        ["Using sample s rather than known σ for μ", "Requires t* critical value with df = n − 1"],
        ["Checking n·p̂ ≥ 10 and n(1 − p̂) ≥ 10", "Verifies Normal model fit for a proportion"],
      ],
    },
    check: {
      prompt:
        "A random survey reports a 95% confidence interval of (0.44, 0.56) for the proportion of county homes owning backup batteries. Which interpretation is statistically accurate?",
      choices: [
        "We are 95% confident (0.44, 0.56) captures the true share of county homes with backup batteries",
        "There is a 95% chance that a randomly picked county home owns between 0.44 and 0.56 backup batteries",
        "Exactly 95% of future random samples from this county will yield sample proportions inside (0.44, 0.56)",
      ],
      correct: 0,
    },
    reteach:
      "Distinguish the confidence interval from the confidence level: one interval estimates a single fixed population number (p or μ), while 95% confidence describes the long-run capture rate of the method across repeated random samples. Check Random, 10%, and Normal/Large Counts before computing, confirm you used z* for proportions and t*_(n−1) for means, and verify that √n sits in the denominator of your standard error.",
    transfer: {
      setting: "In a municipal drinking-water audit",
      prompt:
        "Inspectors randomly sample 80 water taps from 6,000 homes and find 6 taps exceed a trace-mineral threshold (p̂ = 0.075). Should they publish a standard one-proportion z-interval?",
      choices: [
        "Yes, because sample size n = 80 ≥ 30 automatically satisfies the Normal condition for proportions",
        "No, because the Large Counts check fails with only 6 observed successes (n·p̂ = 6 < 10)",
        "No, because the 10% independence check fails when sampling 80 taps out of 6,000 homes",
      ],
      correct: 1,
    },
    show: {
      prompt:
        "A random sample of 25 lithium cells from a batch of 1,500 has symmetric charge times with no outliers, x̄ = 48.0 min, and s = 4.0 min. Using t*_24 = 2.064, build the 95% confidence interval for μ and evaluate a manufacturer claim of μ = 45.5 min.",
      choices: [
        "(47.20, 48.80) min; 45.5 min stays plausible because 25 cells is smaller than 30",
        "(39.74, 56.26) min; 45.5 min stays plausible because it sits inside the interval",
        "(46.35, 49.65) min; 45.5 min is not plausible because it falls below the 95% interval",
      ],
      correct: 2,
      rubric: {
        what: "verifying inference conditions, constructing proportion and mean confidence intervals, and interpreting intervals and plausibility in context",
        notYet:
          "Uses sample standard deviation s in place of s / √n, applies the n ≥ 30 mean rule to proportions, or interprets the interval as describing individual data points.",
        partly:
          "Computes the numeric interval bounds accurately, yet skips one inference condition or phrases the confidence interpretation inaccurately.",
        yes: "Checks Random, 10%, and Normal/Large Counts accurately, computes exact z* or t* intervals, and interprets capture and parameter plausibility cleanly in context.",
      },
    },
  },

  "aivo.math.12.errors-and-power": {
    materials:
      "2×2 decision-error matrix cards, overlapping null-and-alternative curve overlays, power-lever boards, and contextual risk cards",
    teach:
      "Every significance test carries two distinct error risks tied to which hypothesis is truly correct. A Type I error rejects a true H₀ (a false alarm), occurring with probability α; a Type II error fails to reject a false H₀ (a missed real effect), occurring with probability β. Statistical power equals 1 − β: the probability of correctly rejecting H₀ when a specific alternative parameter value is true. Enlarging sample size n narrows the sampling distribution and raises power without increasing α; raising α also raises power (at the cost of higher Type I risk), and larger true effects farther from H₀ are detected with higher power.",
    guided: {
      prompt:
        "A bridge sensor tests H₀: μ = 12 mm (safe cable stretch) against Hₐ: μ > 12 mm (unsafe stretch requiring closure). Match Type I and Type II errors to their real-world consequences.",
      choices: [
        "Type I leaves an unsafe bridge open to traffic; Type II closes a safe bridge unnecessarily",
        "Type I closes an unsafe bridge accurately; Type II leaves a safe bridge open accurately",
        "Type I closes a safe bridge unnecessarily; Type II leaves an unsafe bridge open",
      ],
      correct: 2,
      hint: "Anchor each error to reality first: Type I happens when H₀ is truly safe, while Type II happens when Hₐ is truly unsafe.",
    },
    practice: {
      prompt:
        "A drug trial testing H₀: p = 0.50 vs Hₐ: p > 0.50 achieves power 0.68 against true p = 0.60 using α = 0.05 and n = 80. What is β when p = 0.60, and which single change raises power without raising Type I risk?",
      choices: [
        "β = 0.32; increase the sample size n while keeping α = 0.05 fixed",
        "β = 0.05; tighten the significance level α from 0.05 down to 0.01",
        "β = 0.68; reduce the sample size n to shrink the standard error",
      ],
      correct: 0,
    },
    sort: {
      prompt:
        "Holding all other design settings fixed, match each plan modification to its exact effect on statistical power (1 − β).",
      pairs: [
        ["Increasing sample size from n = 40 to n = 160", "Increases power (narrower sampling distribution)"],
        ["Lowering α from 0.05 to 0.01", "Decreases power (stricter rejection threshold)"],
        ["True parameter lies farther from H₀", "Increases power (less curve overlap)"],
        ["Lowering measurement noise σ", "Increases power (tighter standard error)"],
      ],
    },
    check: {
      prompt:
        "A wildfire-smoke monitor tests H₀: air is safe vs Hₐ: air is hazardous. Health leaders judge missing a true smoke hazard (Type II) far worse than issuing a cautious advisory (Type I). Which significance-level choice aligns with that risk priority?",
      choices: [
        "Set a stricter α = 0.001 so the monitor raises power to detect hazardous smoke",
        "Set a larger α = 0.10 (plus added sensors) to lower β and boost detection power",
        "Keep α = 0.05 because significance level has zero relationship with Type II error probability",
      ],
      correct: 1,
    },
    reteach:
      "Always build a quick 2 × 2 truth-versus-decision grid before naming errors. Column 1 is 'H₀ is truly right' (rejecting here = Type I, probability α); Column 2 is 'Hₐ is truly right' (not rejecting here = Type II, probability β; rejecting here = Power = 1 − β). Remember that changing α alone trades Type I against Type II in opposite directions, whereas increasing sample size n improves precision and lifts power cleanly.",
    transfer: {
      setting: "In a semiconductor wafer QA line",
      prompt:
        "Engineers test H₀: p = 0.02 vs Hₐ: p > 0.02 for faulty chips, where Type I halts a healthy line and Type II ships defective chips. If engineers shift α from 0.05 down to 0.01 at the same sample size n, what trade-off occurs?",
      choices: [
        "Both Type I probability α and Type II probability β decrease simultaneously across tests",
        "False line halts increase to 5% while power to detect faulty wafers also climbs steadily",
        "False line halts drop to 1%, while β rises and power to catch faulty batches drops",
      ],
      correct: 2,
    },
    show: {
      prompt:
        "A trial tests H₀: μ = 130 mmHg vs Hₐ: μ < 130 mmHg for a blood-pressure medicine at α = 0.05 with n = 50, yielding power 0.74 if true μ = 124 mmHg. Interpret 0.74 in context and state β when true μ = 124 mmHg.",
      choices: [
        "If true μ = 124 mmHg, chance of correctly rejecting H₀ is 0.74 and β = 0.26",
        "There is a 0.74 probability that H₀ is false and a 0.26 probability of a Type I error",
        "If true μ = 130 mmHg, the trial has 0.74 chance of rejecting H₀ and β = 0.05",
      ],
      correct: 0,
      rubric: {
        what: "distinguishing Type I and Type II errors in context and analyzing how α, sample size n, and effect size govern power",
        notYet:
          "Swaps Type I and Type II consequences, claims lowering α increases power, or treats power as the probability that Hₐ is true.",
        partly:
          "Identifies Type I and Type II errors in context accurately, yet misstates the trade-off between α and β or skips the specific alternative value when interpreting power.",
        yes: "Matches both decision errors to real-world consequences, computes β = 1 − power, interprets power conditionally on a specific true alternative, and predicts design-lever effects accurately.",
      },
    },
  },

  "aivo.math.12.evaluate-definite-integrals": {
    materials:
      "signed-area graph boards, FTC evaluation brackets, polynomial antiderivative cards, and net-change interpretation strips",
    teach:
      "The Fundamental Theorem of Calculus (Evaluation Part) connects antiderivatives directly to definite integrals: if f is continuous on [a, b] and F is any antiderivative satisfying F′ = f, then ∫ₐᵇ f(x) dx = F(b) − F(a). Because any integration constant +C cancels in (F(b) + C) − (F(a) + C), we evaluate with C = 0. Geometrically, ∫ₐᵇ f(x) dx computes net signed area between y = f(x) and the x-axis (positive above, negative below); physically, integrating a rate function r(t) over [a, b] yields the exact net change accumulated from t = a to t = b.",
    guided: {
      prompt:
        "Apply the Fundamental Theorem of Calculus to evaluate the definite integral ∫₁³ (3x² − 2x + 4) dx.",
      choices: [
        "26, computing F(3) − F(1) = 30 − 4 for F(x) = x³ − x² + 4x",
        "30, evaluating F(x) = x³ − x² + 4x at the upper limit x = 3",
        "20, evaluating the integrand at x = 3 and subtracting its value at x = 1",
      ],
      correct: 0,
      hint: "Find the antiderivative F(x) = x³ − x² + 4x first, evaluate F(3) and F(1) separately, then subtract F(3) − F(1).",
    },
    practice: {
      prompt:
        "Evaluate ∫₀⁴ (6x − 3x²) dx with the Fundamental Theorem of Calculus and interpret the sign of your result geometrically.",
      choices: [
        "+16, because definite integrals convert regions below the x-axis into positive area",
        "−24, evaluating the integrand at x = 4 and subtracting its value at x = 0",
        "−16, since negative area on [2, 4] outweighs positive area on [0, 2]",
      ],
      correct: 2,
    },
    sort: {
      prompt:
        "Match each definite integral of a polynomial to its exact numerical value.",
      pairs: [
        ["∫₀² (4x³) dx", "Value = 16"],
        ["∫₁⁴ (2x + 1) dx", "Value = 18"],
        ["∫₋₂² (3x² − 1) dx", "Value = 12"],
        ["∫₀³ (4 − 2x) dx", "Value = 3"],
      ],
    },
    check: {
      prompt:
        "Water enters a municipal tank at rate R(t) = 12t − 3t² thousand liters per hour for 0 ≤ t ≤ 4 hours. Evaluate ∫₁³ R(t) dt and state its contextual meaning.",
      choices: [
        "22 thousand liters per hour, giving the inflow rate right at t = 3 hours",
        "22 thousand liters, the net water volume added from t = 1 to t = 3 hours",
        "27 thousand liters, the cumulative volume added from t = 0 to t = 3 hours",
      ],
      correct: 1,
    },
    reteach:
      "Execute the FTC in three clean lines every time. Line 1: write the antiderivative F(x) and mentally differentiate it back to confirm every coefficient matches f(x). Line 2: compute [F(b)] − [F(a)] with full parentheses around F(a) so subtracting a negative number turns positive cleanly. Line 3: multiply the integrand's rate units by the input units (for example, liters/hour × hours = liters) to write the exact net-accumulation meaning.",
    transfer: {
      setting: "In a solar-microgrid energy log",
      prompt:
        "A rooftop array's net power (generation minus load) is P(t) = 3t² − 12t + 9 kilowatts across 0 ≤ t ≤ 4 hours. Compute the net energy change ∫₀⁴ P(t) dt in kilowatt-hours (kWh).",
      choices: [
        "+4 kWh, representing a net gain of 4 kilowatt-hours stored over the 4-hour window",
        "+9 kWh, reading the initial output P(0) = 9 as the accumulated energy stored",
        "−4 kWh, evaluating F(0) − F(4) across the 4-hour operating window",
      ],
      correct: 0,
    },
    show: {
      prompt:
        "Evaluate ∫₋₁² (4x³ − 6x² + 2x + 5) dx completely using the Fundamental Theorem of Calculus.",
      choices: [
        "13, combining F(2) = 14 and F(−1) = −1 across the interval endpoints",
        "14, evaluating F(x) = x⁴ − 2x³ + x² + 5x at the upper boundary x = 2",
        "15, computing F(2) − F(−1) = 14 − (−1) for F(x) = x⁴ − 2x³ + x² + 5x",
      ],
      correct: 2,
      rubric: {
        what: "evaluating polynomial definite integrals with the Fundamental Theorem of Calculus and interpreting net signed area and net change",
        notYet:
          "Substitutes integration limits directly into the integrand f(x) rather than an antiderivative F(x), or drops the lower-limit subtraction.",
        partly:
          "Finds the polynomial antiderivative accurately, yet makes sign mistakes when subtracting a negative F(a) or confuses rate units with accumulated units.",
        yes: "Computes polynomial antiderivatives and F(b) − F(a) cleanly, including negative limits, and interprets signed area and net accumulation accurately.",
      },
    },
  },

  "aivo.math.12.first-derivative-test": {
    materials:
      "derivative sign-chart strips, factored critical-point cards, graphing calculators, and local-extremum classification mats",
    teach:
      "A critical number c inside the domain of f is an input where f′(c) = 0 or f′(c) is undefined. Every local maximum or minimum occurs at a critical number, yet a critical number creates a turn only when f′(x) actually changes sign across c (the First Derivative Test). When f′ switches from positive to negative across c, f climbs then falls to form a local maximum; when f′ switches from negative to positive, f falls then climbs to form a local minimum; when f′ keeps the same sign on both sides of c, the graph flattens momentarily with neither a local maximum nor a local minimum.",
    guided: {
      prompt:
        "For f(x) = x³ − 6x² + 9x + 2, factor f′(x) to locate all critical numbers and apply the First Derivative Test.",
      choices: [
        "Local minimum at x = 1 and local maximum at x = 3, as f′ switches − to + then + to −",
        "Local maximum at x = 1 and local minimum at x = 3, as f′ flips + to − then − to +",
        "Neither critical point is a local extremum because f′(x) = 0 at both x = 1 and x = 3",
      ],
      correct: 1,
      hint: "Factor f′(x) = 3(x − 1)(x − 3), then test x = 0, x = 2, and x = 4 in f′(x) to record its signs.",
    },
    practice: {
      prompt:
        "A polynomial g has factored derivative g′(x) = (x + 2)²(x − 4). Locate every critical number and classify each using the First Derivative Test.",
      choices: [
        "Neither extremum at x = −2 (g′ stays negative on both sides) and a local minimum at x = 4",
        "Local maximum at x = −2 and local minimum at x = 4 because both are zeros of g′(x)",
        "Local minimum at x = −2 and local maximum at x = 4 because squared factors invert signs",
      ],
      correct: 0,
    },
    sort: {
      prompt:
        "For a continuous function with critical number c, match each First Derivative Test sign transition across c to its exact conclusion.",
      pairs: [
        ["f′ > 0 left of c, f′ < 0 right of c", "Local maximum at x = c"],
        ["f′ < 0 left of c, f′ > 0 right of c", "Local minimum at x = c"],
        ["f′ > 0 left of c, f′ > 0 right of c", "Neither (keeps increasing through c)"],
        ["f′ < 0 left of c, f′ < 0 right of c", "Neither (keeps decreasing through c)"],
      ],
    },
    check: {
      prompt:
        "For h(x) = 2x³ + 3x² − 36x + 5, determine the open interval where h is decreasing and give the coordinates of its local minimum.",
      choices: [
        "Decreasing on (−∞, −3) and (2, ∞), with local minimum at (−3, 86)",
        "Decreasing on (−3, 2), with local minimum at (−3, 86) where h′ hits zero first",
        "Decreasing on (−3, 2), with local minimum at (2, −39) where h′ switches from − to +",
      ],
      correct: 2,
    },
    reteach:
      "Sketch a horizontal sign line labeled f′(x) and mark every critical number in order. Pick one clean test value in each open interval, plug it into the factored derivative f′(x) (never into f(x)!) solely to record + or −, and draw rising arrows (↗) under + and falling arrows (↘) under −. Peak shapes (↗ ↘) pinpoint local maxima, valley shapes (↘ ↗) pinpoint local minima, and matching arrows show flat shelves with no extremum.",
    transfer: {
      setting: "In a pharmacology dosing curve",
      prompt:
        "Bloodstream concentration of a medicine (in mg/L) for t > 0 hours has rate of change C′(t) = 12 − 3t². When does concentration reach its local maximum, and what sign change confirms it?",
      choices: [
        "At t = 4 hours, because C′(t) switches from negative to positive past t = 4",
        "At t = 2 hours, because C′(t) switches from positive on (0, 2) to negative for t > 2",
        "At t = 2 hours, because C′(t) stays positive immediately before and after t = 2",
      ],
      correct: 1,
    },
    show: {
      prompt:
        "For p(x) = x⁴ − 4x³ + 10, find all critical numbers, apply the First Derivative Test across each interval, and classify every critical point with coordinates.",
      choices: [
        "x = 0 (neither extremum, p′ stays negative) and x = 3 (local minimum at (3, −17))",
        "Critical numbers x = 0 (local maximum at (0, 10)) and x = 3 (local minimum at (3, −17))",
        "Critical numbers x = 0 (local minimum at (0, 10)) and x = 3 (local maximum at (3, −17))",
      ],
      correct: 0,
      rubric: {
        what: "locating critical numbers and classifying local maxima, local minima, and non-extrema with the First Derivative Test",
        notYet:
          "Assumes every zero of f′(x) is a local extremum, evaluates test points in f(x) instead of f′(x), or reverses the +/− turning rules.",
        partly:
          "Finds critical numbers and intervals of increase/decrease correctly, yet overlooks repeated-root factors where f′ keeps the same sign.",
        yes: "Factors f′(x) accurately, builds verified sign charts across all critical numbers, and classifies local maxima, minima, and shelf points with exact coordinates.",
      },
    },
  },

  "aivo.math.12.motion-derivatives": {
    materials:
      "rectilinear-motion number lines, stacked velocity-acceleration sign charts, graphing calculators, and speed-behavior cards",
    teach:
      "For straight-line motion modeled by position s(t), the first derivative v(t) = s′(t) gives signed velocity (moving forward when v > 0, backward when v < 0, momentarily at rest when v = 0), while the second derivative a(t) = v′(t) = s″(t) gives acceleration (the instantaneous rate of change of velocity). Avoid assuming positive acceleration always increases speed: an object speeds up whenever velocity and acceleration share the same sign (both positive or both negative), and slows down whenever velocity and acceleration have opposite signs.",
    guided: {
      prompt:
        "A robotic shuttle moves along a linear track with position s(t) = t³ − 9t² + 24t meters for t ≥ 0 seconds. Find v(t), a(t), and all times when the shuttle is momentarily at rest.",
      choices: [
        "v(t) = 3t² − 18t + 24 and a(t) = 6t − 18; at rest only at t = 3 seconds",
        "v(t) = 6t − 18 and a(t) = 3t² − 18t + 24; at rest at t = 0 and t = 3 seconds",
        "v(t) = 3t² − 18t + 24 and a(t) = 6t − 18; at rest at t = 2 s and t = 4 s",
      ],
      correct: 2,
      hint: "Differentiate s(t) once for v(t), differentiate again for a(t), and factor v(t) = 3(t − 2)(t − 4) to solve v(t) = 0.",
    },
    practice: {
      prompt:
        "A particle follows s(t) = t³ − 6t² + 9t + 1 meters for t ≥ 0 seconds. Determine whether its speed is increasing or decreasing at t = 2.5 seconds.",
      choices: [
        "Speeding up, because positive acceleration a(2.5) = +3 m/s² increases speed",
        "Slowing down, since v(2.5) = −2.25 and a(2.5) = +3 have opposite signs",
        "Speeding up, because both velocity and acceleration stay negative on (1, 3)",
      ],
      correct: 1,
    },
    sort: {
      prompt:
        "Match each instantaneous velocity and acceleration sign pair at time t₀ to the object's exact motion description.",
      pairs: [
        ["v(t₀) = +4 m/s, a(t₀) = +2 m/s²", "Moving forward and speeding up"],
        ["v(t₀) = +4 m/s, a(t₀) = −2 m/s²", "Moving forward and slowing down"],
        ["v(t₀) = −4 m/s, a(t₀) = −2 m/s²", "Moving backward and speeding up"],
        ["v(t₀) = −4 m/s, a(t₀) = +2 m/s²", "Moving backward and slowing down"],
      ],
    },
    check: {
      prompt:
        "A survey drone's altitude is h(t) = −5t² + 30t + 8 meters for t ≥ 0 seconds. Compute v(4) and a(4) and describe the drone's vertical motion at t = 4 seconds.",
      choices: [
        "v(4) = −10 m/s and a(4) = −10 m/s²; descending and speeding up because both signs are negative",
        "v(4) = −10 m/s and a(4) = −10 m/s²; descending and slowing down because acceleration is negative",
        "v(4) = +10 m/s and a(4) = −10 m/s²; ascending and slowing down toward its peak height",
      ],
      correct: 0,
    },
    reteach:
      "Stack two aligned sign lines directly on top of each other: v(t) on the top track and a(t) on the bottom track. Read travel direction from the v(t) line alone (+ means forward, − means backward, zero with sign switch means turnaround). To judge speed, look straight down across both tracks at your chosen time t: matching signs (+/+ or −/−) mean speeding up, while opposite signs (+/− or −/+) mean slowing down.",
    transfer: {
      setting: "In an autonomous-braking test lane",
      prompt:
        "An electric test cart's position is s(t) = 2t³ − 15t² + 24t meters for t ≥ 0 seconds. On which open time interval is the cart moving backward?",
      choices: [
        "On (0, 2.5) seconds, where acceleration a(t) = 12t − 30 is negative",
        "On (0, 1) and (4, ∞) seconds, where velocity v(t) is positive",
        "On (1, 4) seconds, where velocity v(t) = 6(t − 1)(t − 4) is negative",
      ],
      correct: 2,
    },
    show: {
      prompt:
        "A sensor sled travels with position s(t) = t³ − 12t² + 36t meters for t ≥ 0 seconds. Evaluate v(3) and a(3), then determine both its direction and whether it is speeding up or slowing down at t = 3 seconds.",
      choices: [
        "v(3) = −9 m/s and a(3) = −6 m/s²; moving backward and slowing down",
        "v(3) = −9 m/s and a(3) = −6 m/s²; moving backward and speeding up",
        "v(3) = +9 m/s and a(3) = −6 m/s²; moving forward and slowing down",
      ],
      correct: 1,
      rubric: {
        what: "relating position, velocity, and acceleration via first and second derivatives and analyzing direction and speed behavior",
        notYet:
          "Equates negative acceleration automatically with slowing down, confuses position sign with direction, or uses a(t) = 0 to find stops.",
        partly:
          "Computes v(t) and a(t) accurately and determines direction, yet misinterprets speeding up when both velocity and acceleration are negative.",
        yes: "Derives v(t) and a(t) cleanly, identifies rest and backward intervals from v(t), and compares signs of v and a accurately to judge speeding up versus slowing down.",
      },
    },
  },

  "aivo.math.12.riemann-sum-estimates": {
    materials:
      "partitioned coordinate grids, transparent rectangle-strip overlays, graphing calculators, and underestimate/overestimate reference cards",
    teach:
      "A Riemann sum approximates the signed area under y = f(x) across [a, b] by partitioning the interval into n strips of width Δx = (b − a) / n (or individual table widths Δxᵢ) and summing rectangle areas Σ f(xᵢ*)·Δx. Choosing each strip's left edge produces the left sum Lₙ, the right edge produces the right sum Rₙ, and the center produces the midpoint sum Mₙ. Monotonicity predicts error direction cleanly: on a strictly increasing curve, Lₙ underestimates and Rₙ overestimates the exact integral; on a strictly decreasing curve, Lₙ overestimates and Rₙ underestimates.",
    guided: {
      prompt:
        "Approximate ∫₀⁴ x² dx using n = 4 equal subintervals (Δx = 1) with a left Riemann sum L₄, and note how it compares to the exact integral.",
      choices: [
        "14, summing (0² + 1² + 2² + 3²) × 1, which underestimates the exact area",
        "30, summing (1² + 2² + 3² + 4²) × 1, which overestimates the exact area",
        "21, summing (0.5² + 1.5² + 2.5² + 3.5²) × 1 at strip midpoints",
      ],
      correct: 0,
      hint: "List the four subintervals [0,1], [1,2], [2,3], [3,4] and use the left endpoint of each strip for the rectangle height.",
    },
    practice: {
      prompt:
        "Approximate ∫₁⁵ (2x + 1) dx using n = 2 equal subintervals (Δx = 2) with the midpoint Riemann sum M₂.",
      choices: [
        "14, summing the two midpoint heights f(2) = 5 and f(4) = 9 directly",
        "28, multiplying strip width Δx = 2 by the midpoint heights f(2) + f(4) = 5 + 9",
        "36, multiplying strip width Δx = 2 by the right-endpoint heights f(3) + f(5) = 7 + 11",
      ],
      correct: 1,
    },
    sort: {
      prompt:
        "Match each Riemann-sum construction on [0, 6] to how its estimate compares with the exact integral ∫₀⁶ f(x) dx.",
      pairs: [
        ["Left sum on a strictly increasing function", "Underestimates the exact integral"],
        ["Right sum on a strictly increasing function", "Overestimates the exact integral"],
        ["Left sum on a strictly decreasing function", "Overestimates the exact integral"],
        ["Right sum on a strictly decreasing function", "Underestimates the exact integral"],
      ],
    },
    check: {
      prompt:
        "The strictly decreasing function g(x) = 18 − x² is approximated on [0, 3] with n = 3 equal subintervals (Δx = 1). Compute L₃ and R₃ and state how they bracket the true integral.",
      choices: [
        "L₃ = 40 (underestimate) and R₃ = 49 (overestimate) on [0, 3]",
        "L₃ = 58 (overestimate) and R₃ = 40 (underestimate) on [0, 3]",
        "L₃ = 49 (overestimate) and R₃ = 40 (underestimate) on [0, 3]",
      ],
      correct: 2,
    },
    reteach:
      "Write down the subinterval brackets first—n rectangles always sit on n intervals separated by n + 1 endpoints—and verify you add exactly n strip areas. On irregular data tables, compute each strip's own width Δxᵢ = xᵢ − xᵢ₋₁ individually before multiplying by its left or right height. Sketching one rectangle on an increasing or decreasing segment immediately confirms whether the flat top protrudes above (overestimate) or tucks under (underestimate) the curve.",
    transfer: {
      setting: "In a river-discharge hydrology survey",
      prompt:
        "Hydrologists log stream flow r(t) (in m³/s) at uneven times: r(0) = 10, r(2) = 14, r(5) = 18, and r(9) = 20. Compute a right Riemann sum over the three intervals to estimate total water volume from t = 0 to t = 9 seconds.",
      choices: [
        "134 m³, summing 2(10) + 3(14) + 4(18) with left-endpoint heights",
        "156 m³, multiplying a constant width of 3 seconds by 14 + 18 + 20",
        "162 m³, summing 2(14) + 3(18) + 4(20) using each interval's actual width",
      ],
      correct: 2,
    },
    show: {
      prompt:
        "For f(x) = x² + 2 on [0, 6] with n = 3 equal subintervals (Δx = 2), compute L₃, M₃, and R₃ and order them from smallest to largest.",
      choices: [
        "L₃ = 52 < M₃ = 82 < R₃ = 124, with M₃ closest to the exact integral 84",
        "L₃ = 26 < M₃ = 41 < R₃ = 62, summing the three selected heights for each rule",
        "R₃ = 124 < M₃ = 82 < L₃ = 52, because upward curvature reverses left and right order",
      ],
      correct: 0,
      rubric: {
        what: "computing left, right, and midpoint Riemann sums across uniform and uneven partitions and comparing error direction",
        notYet:
          "Sums n + 1 endpoint heights instead of n strips, drops the width multiplier Δx, or applies uniform widths to uneven table gaps.",
        partly:
          "Computes uniform left and right sums accurately, yet miscalculates midpoint inputs or reverses overestimate/underestimate rules on decreasing curves.",
        yes: "Computes exact Lₙ, Rₙ, and Mₙ estimates on uniform and irregular partitions and justifies underestimate/overestimate ordering from monotonicity.",
      },
    },
  },

  "aivo.math.12.run-significance-tests": {
    materials:
      "State-Plan-Do-Conclude inference templates, standard Normal and Student-t tail tables, scientific calculators, and p-value phrasing strips",
    teach:
      "A significance test weighs observed sample evidence against a null population claim H₀—always stated using population parameters p or μ, never sample values p̂ or x̄. After confirming Random, 10%, and Normal/Large Counts conditions, compute the test statistic: z = (p̂ − p₀) / √[p₀(1 − p₀) / n] for a proportion (using null p₀ in the denominator) or t = (x̄ − μ₀) / (s / √n) with df = n − 1 for a mean. The p-value gives the probability, assuming H₀ holds, of observing a result at least as extreme in the direction of Hₐ. If p-value < α, reject H₀ (convincing evidence for Hₐ); if p-value ≥ α, fail to reject H₀ (not convincing evidence for Hₐ—never claim H₀ is proven).",
    guided: {
      prompt:
        "A town asserts 20% of households compost (H₀: p = 0.20 vs Hₐ: p > 0.20). A random sample of 400 households from 10,000 finds 98 that compost (p̂ = 0.245). Calculate the one-proportion z-test statistic.",
      choices: [
        "z = 0.045, taking the difference p̂ − p₀ directly as the standardized score",
        "z = 2.25, computing (0.245 − 0.20) / √[0.20(0.80) / 400]",
        "z = 2.09, computing (0.245 − 0.20) / √[0.245(0.755) / 400]",
      ],
      correct: 1,
      hint: "For a proportion significance test, plug the null value p₀ = 0.20 into √[p₀(1 − p₀) / n] = 0.02, then divide (p̂ − p₀) by 0.02.",
    },
    practice: {
      prompt:
        "A roaster targets mean bag mass μ₀ = 340 g. A random sample of 25 bags (symmetric, no outliers) yields x̄ = 336 g and s = 8 g. Test H₀: μ = 340 vs Hₐ: μ ≠ 340 at α = 0.05, given P(t ≤ −2.50) = 0.00984 for df = 24.",
      choices: [
        "t = −2.50, p-value = 0.0098 < 0.05; reject H₀ using the single lower-tail area",
        "t = −0.50, p-value = 0.622 ≥ 0.05; fail to reject H₀ using s = 8 in the denominator",
        "t = −2.50, two-sided p-value = 0.0197 < 0.05; reject H₀ and conclude μ differs from 340 g",
      ],
      correct: 2,
    },
    sort: {
      prompt:
        "Match each stage of a hypothesis test to its required statistical rule.",
      pairs: [
        ["Stating H₀ and Hₐ", "Write population parameters (p or μ), never sample statistics"],
        ["Interpreting p-value = 0.03", "Chance of data this extreme if H₀ is true equals 0.03"],
        ["Decision when p = 0.14, α = 0.05", "Fail to reject H₀; insufficient evidence for Hₐ"],
        ["Two-sided alternative Hₐ: μ ≠ μ₀", "Double the single-tail probability beyond |t|"],
      ],
    },
    check: {
      prompt:
        "A significance test of H₀: p = 0.70 against Hₐ: p < 0.70 yields p-value = 0.18 at α = 0.05. Which conclusion states the outcome accurately?",
      choices: [
        "Fail to reject H₀ (0.18 ≥ 0.05); not convincing evidence that true p < 0.70",
        "Accept and prove H₀ because 0.18 > 0.05 verifies that the population proportion equals exactly 0.70",
        "Reject H₀ because there is only an 18% probability that the null hypothesis is actually true",
      ],
      correct: 0,
    },
    reteach:
      "Follow State–Plan–Do–Conclude in fixed sequence. State the parameter in words and write H₀, Hₐ with p or μ. Plan by checking Random, 10%, and Normal/Large Counts (remembering n·p₀ and n(1 − p₀) use p₀!). Do the test statistic and verify whether Hₐ calls for one tail (< or >) or two tails (≠). Conclude by explicitly comparing p-value to α and tying the verdict back to Hₐ in context without claiming to 'prove H₀'.",
    transfer: {
      setting: "In an urban-transit punctuality audit",
      prompt:
        "A rail agency claims 85% of trains arrive on time (H₀: p = 0.85 vs Hₐ: p < 0.85). A random sample of 200 trips logs 160 on-time arrivals (p̂ = 0.80). Given P(Z ≤ −1.98) = 0.0239, find z and the test decision at α = 0.05.",
      choices: [
        "z ≈ −1.98, p-value ≈ 0.024 < 0.05; reject H₀ and conclude on-time rate < 85%",
        "z ≈ −1.98, p-value ≈ 0.048 < 0.05; reject H₀ after doubling the tail area for Hₐ: p < 0.85",
        "z ≈ −1.98, p-value ≈ 0.024; fail to reject H₀ because 0.80 is only 0.05 below 0.85",
      ],
      correct: 0,
    },
    show: {
      prompt:
        "A battery maker claims mean life μ₀ = 60 months. A random sample of 36 independent batteries (mild right skew, no outliers) shows x̄ = 58.2 months and s = 4.8 months. Test H₀: μ = 60 vs Hₐ: μ < 60 at α = 0.05, given P(t ≤ −2.25) = 0.0154 for df = 35.",
      choices: [
        "Normal condition cannot hold due to mild right skew; no t-test is permitted at n = 36",
        "Conditions hold (n = 36 ≥ 30); t = −2.25, p = 0.0154 < 0.05; reject H₀ (μ < 60)",
        "Conditions hold; t = −0.375, p-value = 0.355 ≥ 0.05; do not reject H₀ at α = 0.05",
      ],
      correct: 1,
      rubric: {
        what: "carrying out one-sample proportion and mean significance tests with valid hypotheses, conditions, test statistics, p-values, and contextual conclusions",
        notYet:
          "Writes hypotheses with p̂ or x̄, substitutes p̂ into a proportion test's null standard deviation, or states that non-rejection proves H₀.",
        partly:
          "Calculates z or t accurately, yet forgets to double two-sided tail areas or states a generic reject/retain decision detached from context.",
        yes: "Formulates parameter hypotheses, verifies all three conditions, computes accurate z or t statistics and p-values, and writes precise contextual conclusions.",
      },
    },
  },

  "aivo.math.12.sampling-distributions-clt": {
    materials:
      "sampling-distribution simulation strips, Normal-table probability cards, CLT condition mats, and scientific calculators",
    teach:
      "A sampling distribution tracks how a sample statistic (p̂ or x̄) varies across all possible random samples of size n from a fixed population. For sample proportions p̂, center is μ_p̂ = p, spread is σ_p̂ = √[p(1 − p) / n] (when n ≤ 0.10N), and shape is approximately Normal when np ≥ 10 and n(1 − p) ≥ 10. For sample means x̄, center is μ_x̄ = μ, spread is σ_x̄ = σ / √n (when n ≤ 0.10N), and the Central Limit Theorem (CLT) guarantees that x̄ becomes approximately Normal for sufficiently large samples (n ≥ 30), even when the underlying population is strongly skewed.",
    guided: {
      prompt:
        "Warehouse package weights are strongly right-skewed with mean μ = 500 g and standard deviation σ = 36 g. Describe the center, spread, and shape of the sampling distribution of x̄ for random samples of size n = 81.",
      choices: [
        "Strongly right-skewed with mean 500 g and standard deviation 36 g, mirroring the warehouse population",
        "Approximately Normal with mean 500 g and standard deviation 0.44 g, dividing 36 by 81",
        "Approximately Normal (by CLT, n = 81 ≥ 30) with mean 500 g and standard deviation 4 g",
      ],
      correct: 2,
      hint: "The mean stays μ = 500 g, the spread shrinks by √81 = 9, and n = 81 ≥ 30 invokes the Central Limit Theorem.",
    },
    practice: {
      prompt:
        "In a large city, 36% of commuters hold transit passes (p = 0.36). For random samples of size n = 144, find μ_p̂ and σ_p̂, check the Normal condition, and evaluate P(p̂ > 0.44) using P(Z > 2.00) = 0.0228.",
      choices: [
        "μ_p̂ = 0.36, σ_p̂ = 0.04, Normal fits (51.84 and 92.16 ≥ 10), and P(p̂ > 0.44) ≈ 0.0228",
        "μ_p̂ = 0.36, σ_p̂ = 0.0016, Normal fits (51.84 and 92.16 ≥ 10), and P(p̂ > 0.44) ≈ 0.0001",
        "μ_p̂ = 0.36, σ_p̂ = 0.04, Normal model does not apply because p = 0.36 lies below 0.50",
      ],
      correct: 0,
    },
    sort: {
      prompt:
        "Match each population and sample-size scenario to the accurate shape conclusion for its sampling distribution.",
      pairs: [
        ["Right-skewed population, sample mean x̄ with n = 50", "Approximately Normal by the Central Limit Theorem"],
        ["Right-skewed population, sample mean x̄ with n = 8", "Remains right-skewed (n too small for CLT)"],
        ["Normal population, sample mean x̄ with n = 6", "Exactly Normal for any sample size n"],
        ["Population with p = 0.08, sample proportion p̂ with n = 80", "Right-skewed (np = 6.4 < 10 fails Large Counts)"],
      ],
    },
    check: {
      prompt:
        "Call-center hold times have population mean μ = 12 minutes and σ = 6 minutes. How does the sampling distribution of x̄ change when sample size rises from n = 36 to n = 144?",
      choices: [
        "Center stays 12 minutes, while standard deviation drops to one-fourth (from 1.0 to 0.25 min)",
        "Center stays 12 minutes, while standard deviation is cut in half (from 1.0 to 0.5 min)",
        "Both center and standard deviation are cut in half because sample size quadrupled",
      ],
      correct: 1,
    },
    reteach:
      "Keep three separate distributions clear in a sketch: the population (individual measurements), one sample (one set of n measurements), and the sampling distribution (the cloud of x̄ or p̂ values across repeated samples of size n). Raising n never alters the population's own skew; instead, it shrinks the spread of the sampling distribution by 1 / √n and pulls the distribution of x̄ toward a bell shape via the CLT.",
    transfer: {
      setting: "In a botanical seed-germination lab",
      prompt:
        "A vast seed inventory has a 10% defect rate (p = 0.10). A technician compares random sample plans of n = 60 seeds versus n = 225 seeds. For which plan is a Normal model for p̂ valid, and what is σ_p̂?",
      choices: [
        "Both plans are valid because 60 ≥ 30, giving σ_p̂ = 0.039 for the 60-seed plan",
        "Only n = 225 is valid (np = 22.5 ≥ 10, while 60 yields np = 6), giving σ_p̂ = 0.02",
        "Neither plan is valid because p = 0.10 sits too close to zero for any sample size",
      ],
      correct: 1,
    },
    show: {
      prompt:
        "Monthly electricity bills in a large metro region are moderately right-skewed with μ = $140 and σ = $30. For a random sample of n = 100 homes, determine μ_x̄, σ_x̄, and P(x̄ < $135.50) using P(Z < −1.50) = 0.0668.",
      choices: [
        "μ_x̄ = $140, σ_x̄ = $30, z = −0.15, yielding P(x̄ < $135.50) ≈ 0.4404",
        "μ_x̄ = $140, σ_x̄ = $0.30, z = −15.0, yielding P(x̄ < $135.50) ≈ 0.0000",
        "μ_x̄ = $140, σ_x̄ = $3, z = −1.50, yielding P(x̄ < $135.50) ≈ 0.0668",
      ],
      correct: 2,
      rubric: {
        what: "describing center, spread, and shape of sampling distributions for p̂ and x̄ and computing Normal probabilities under the CLT",
        notYet:
          "Divides σ by n instead of √n, confuses population skew with sampling-distribution shape, or applies the n ≥ 30 rule to small-p proportions.",
        partly:
          "Computes center and standard error accurately, yet omits Large Counts or CLT checks before applying a Normal probability calculation.",
        yes: "Determines exact centers and standard deviations for p̂ and x̄, verifies 10% and Normal/CLT criteria cleanly, and computes accurate tail probabilities.",
      },
    },
  },

  "aivo.math.12.solve-optimization": {
    materials:
      "constraint-and-objective work mats, geometric cut-out diagrams, graphing calculators, and Closed Interval Method checklists",
    teach:
      "Applied optimization turns a design choice into a calculus extremum problem in four steps. First write the objective function to maximize or minimize alongside any constraint linking two variables. Second solve the constraint to rewrite the objective in one variable x and record its feasible domain [a, b]. Third differentiate and locate all interior critical numbers where the derivative equals 0 or is undefined. Fourth verify the absolute best value—evaluating the objective at every interior critical point and both domain endpoints on a closed interval (Closed Interval Method), or confirming monotonic sign change on an open interval.",
    guided: {
      prompt:
        "A gardener encloses a rectangular plot with 80 meters of fencing around all four sides. Express area A(x) in terms of width x (meters), find the critical width, and state the maximum area.",
      choices: [
        "A(x) = 40x − x²; critical width x = 20 m produces maximum area 400 m²",
        "A(x) = 80x − x²; critical width x = 40 m produces maximum area 1,600 m²",
        "A(x) = 40x − 2x²; critical width x = 10 m produces maximum area 200 m²",
      ],
      correct: 0,
      hint: "From perimeter 2x + 2y = 80, write y = 40 − x, substitute into A = x·y, and solve A′(x) = 0.",
    },
    practice: {
      prompt:
        "An open-top shipping crate with a square base of side x ft and height h ft must enclose exactly 32 ft³. Minimize total surface area S = x² + 4xh for x > 0 and state the optimal dimensions and minimum area.",
      choices: [
        "Base side x = 2 ft and height h = 8 ft, giving minimum surface area 68 ft²",
        "Base side x = 8 ft and height h = 0.5 ft, giving minimum surface area 80 ft²",
        "Base side x = 4 ft and height h = 2 ft, giving minimum surface area 48 ft²",
      ],
      correct: 2,
    },
    sort: {
      prompt:
        "Match each step in solving a rectangular fencing optimization problem to its mathematical role.",
      pairs: [
        ["Equation linking width and length: 2x + y = 60", "Constraint equation eliminating the second variable"],
        ["Formula A(x) = 60x − 2x² to maximize", "Single-variable objective function"],
        ["Solving A′(x) = 60 − 4x = 0 for x = 15", "Finding the interior critical candidate"],
        ["Comparing A(0), A(15), and A(30)", "Confirming the absolute optimum on [0, 30]"],
      ],
    },
    check: {
      prompt:
        "A factory's profit is P(x) = −x³ + 9x² − 15x + 20 (thousands of dollars) across feasible production 0 ≤ x ≤ 7 thousand units. Compare all interior critical points and endpoints to find the maximum profit.",
      choices: [
        "Maximum profit is $20k at x = 0 because the cubic leading coefficient is negative",
        "Maximum profit is $45k at x = 5, beating P(0) = 20, P(1) = 13, and P(7) = 13",
        "Maximum profit is $13k at x = 1, the first interior critical point where P′(x) = 0",
      ],
      correct: 1,
    },
    reteach:
      "Box the phrase naming what you want largest or smallest—that gives your objective equation. Underline the fixed number (total fencing, fixed volume, or sheet size)—that gives your constraint equation to isolate the extra variable. After solving f′(x) = 0, never stop early: discard any root outside the feasible domain and build a candidate table comparing every valid interior critical point with both closed-interval endpoints.",
    transfer: {
      setting: "In a packaging-engineering studio",
      prompt:
        "An open-top tray is folded from a 12 in × 12 in cardboard square by cutting identical x-by-x inch corners (0 ≤ x ≤ 6), giving volume V(x) = x(12 − 2x)². Which cut size x maximizes tray volume, and what is that maximum?",
      choices: [
        "Cut x = 6 in, yielding maximum volume 144 in³",
        "Cut x = 2 in, yielding maximum volume 128 in³",
        "Cut x = 3 in, yielding maximum volume 108 in³",
      ],
      correct: 1,
    },
    show: {
      prompt:
        "A solar-tilt controller has efficiency score E(x) = x³ − 9x² + 24x + 5 across the allowed mechanical range 0 ≤ x ≤ 6. Compare every interior critical point and both boundary values to identify the absolute maximum score.",
      choices: [
        "Maximum score is 25 at x = 2, because x = 2 is the unique interior local maximum",
        "Maximum score is 21 at x = 4, because x = 4 is the larger interior critical number",
        "Maximum score is 41 at the endpoint x = 6, beating E(0) = 5, E(2) = 25, and E(4) = 21",
      ],
      correct: 2,
      rubric: {
        what: "formulating single-variable objective models from constraints and finding absolute extrema across interior critical points and endpoints",
        notYet:
          "Differentiates the constraint rather than the objective, picks a local extremum without testing endpoints, or accepts roots outside the feasible domain.",
        partly:
          "Builds the single-variable objective and solves f′(x) = 0 accurately, yet skips endpoint comparisons or omits verification of maximum versus minimum.",
        yes: "Formulates constrained single-variable models accurately, computes all critical candidates inside the domain, compares endpoints, and justifies the absolute optimum clearly.",
      },
    },
  },

  "aivo.math.12.two-sample-inference": {
    materials:
      "two-sample inference reference cards, pooled vs unpooled standard-error sheets, z* and t* tables, and scientific calculators",
    teach:
      "Two-sample inference compares parameters from two independent populations or two randomized treatment groups by estimating or testing p₁ − p₂ or μ₁ − μ₂. Because variances of independent statistics add even when we subtract the statistics, the confidence-interval standard error is √[p̂₁(1 − p̂₁)/n₁ + p̂₂(1 − p̂₂)/n₂] for proportions and √(s₁²/n₁ + s₂²/n₂) for means; a two-proportion significance test of H₀: p₁ = p₂ instead pools successes via p̂_c = (x₁ + x₂)/(n₁ + n₂). State your subtraction order clearly, check whether 0 sits inside a confidence interval to judge evidence of a difference, and reserve paired one-sample t-methods whenever the same units are measured twice.",
    guided: {
      prompt:
        "Independent random samples of n₁ = 100 and n₂ = 100 students from two large schools show p̂₁ = 0.60 and p̂₂ = 0.50 support a digital library app. Using z* = 1.96, compute the 95% interval for p₁ − p₂ and judge whether it shows a difference.",
      choices: [
        "(0.030, 0.170); convincing evidence School 1 is higher because 0 lies outside the interval",
        "(−0.037, 0.237); no convincing evidence of a difference because 0 lies inside the interval",
        "(−0.096, 0.296); no convincing evidence of a difference using standard error 0.10",
      ],
      correct: 1,
      hint: "Compute SE = √[0.60(0.40)/100 + 0.50(0.50)/100] = √0.0049 = 0.07, then evaluate 0.10 ± 1.96(0.07) and check if 0 sits inside.",
    },
    practice: {
      prompt:
        "Independent random samples of n₁ = 36 flights on Airline A (x̄₁ = 22.0 min delay, s₁ = 9.0 min) and n₂ = 64 flights on Airline B (x̄₂ = 16.0 min, s₂ = 16.0 min) show mild skew and no outliers. Compute the two-sample t-statistic for μ_A − μ_B.",
      choices: [
        "t = 2.40, using SE = √(9² / 36 + 16² / 64) = 2.50 minutes",
        "t = 1.71, using SE = (9 / √36) + (16 / √64) = 3.50 minutes",
        "t = 0.96, dividing (22.0 − 16.0) by the variance sum 6.25",
      ],
      correct: 0,
    },
    sort: {
      prompt:
        "Match each two-group study scenario or formula rule to its correct inference procedure.",
      pairs: [
        ["Same 30 runners timed before and after a new warm-up", "Paired one-sample t-procedure on differences"],
        ["Independent samples of 45 day and 45 night shift times", "Two-sample t-procedure for μ₁ − μ₂"],
        ["Two randomized groups comparing vaccine vs placebo rates", "Two-proportion z-procedure for p₁ − p₂"],
        ["Two-proportion z-test of H₀: p₁ = p₂", "Uses pooled p̂_c = (x₁ + x₂) / (n₁ + n₂) in SE"],
      ],
    },
    check: {
      prompt:
        "A randomized experiment assigns 200 learners to Method A (140 completions, p̂_A = 0.70) and 200 to Method B (116 completions, p̂_B = 0.58). Compute the pooled proportion p̂_c and the two-proportion z-statistic for H₀: p_A = p_B.",
      choices: [
        "p̂_c = 0.12 and z = 2.50, using p̂_A − p̂_B as the pooled estimate",
        "p̂_c = 0.64 and z = 52.08, dividing 0.12 by the pooled variance 0.002304",
        "p̂_c = 0.64 and z = 2.50, using SE_c = √[0.64(0.36)(1/200 + 1/200)] = 0.048",
      ],
      correct: 2,
    },
    reteach:
      "First run the independence gate: if two readings belong to the same person or matched pair, switch immediately to a paired one-sample t-test on differences. For two genuinely independent samples, remember that standard errors combine under a single square root via Pythagorean variance addition √(SE₁² + SE₂²)—never add raw standard errors linearly or subtract variances. Finally, check whether 0 sits inside a confidence interval and always name your subtraction order (Group 1 minus Group 2).",
    transfer: {
      setting: "In a municipal energy-retrofit study",
      prompt:
        "An analyst compares monthly electricity savings across two independent random samples of 50 homes each (Heat Pump minus Insulation-Only) and reports a 95% confidence interval of (+42, +118) kWh. Which interpretation is supported?",
      choices: [
        "Heat pumps are proven to cause higher savings in every single home because both bounds are positive",
        "There is insufficient evidence of a difference between retrofit types because 42 is smaller than 118",
        "We are 95% confident heat-pump homes average 42 to 118 more kWh saved per month than insulation-only",
      ],
      correct: 2,
    },
    show: {
      prompt:
        "Independent random samples of n₁ = 100 widgets from Plant X (x̄₁ = 54.0 g, s₁ = 6.0 g) and n₂ = 100 widgets from Plant Y (x̄₂ = 51.5 g, s₂ = 8.0 g) show mild skew and no outliers. Using t* = 1.973 (Welch df ≈ 183.6), construct the 95% interval for μ_X − μ_Y and state what it indicates.",
      choices: [
        "(0.53, 4.47) g; convincing evidence Plant X's mean exceeds Plant Y's (wholly above 0)",
        "(−1.45, 6.45) g; no convincing evidence of a difference between plants because 0 lies inside the interval",
        "(1.50, 3.50) g; convincing evidence Plant X's mean mass exceeds Plant Y's using margin 1.00 g",
      ],
      correct: 0,
      rubric: {
        what: "conducting two-sample proportion and mean confidence intervals and significance tests and interpreting differences in context",
        notYet:
          "Applies two-sample formulas to paired data, adds standard errors directly instead of adding variances, or misreads whether 0 inside an interval shows a difference.",
        partly:
          "Computes the two-sample standard error accurately, yet switches pooled versus unpooled formulas or leaves subtraction direction unstated.",
        yes: "Distinguishes independent from paired designs, computes exact pooled and unpooled standard errors and intervals/tests, and interprets zero-containment and direction clearly.",
      },
    },
  },

  "aivo.math.12.write-antiderivatives": {
    materials:
      "reverse power-rule cards, radian trigonometric sign-reversal wheels, family-of-curves graph sheets, and initial-value check mats",
    teach:
      "An antiderivative F(x) reverses differentiation so that F′(x) = f(x). Because any constant differentiates to 0, the general antiderivative is a vertical family F(x) + C containing an arbitrary constant of integration C. Reverse the power rule with ∫ xⁿ dx = xⁿ⁺¹ / (n + 1) + C (for n ≠ −1), and guard radian trigonometric signs carefully: ∫ cos(x) dx = sin(x) + C, whereas ∫ sin(x) dx = −cos(x) + C because d/dx[−cos(x)] = +sin(x). Given an initial condition such as F(a) = b, substitute x = a to solve for the exact constant C.",
    guided: {
      prompt:
        "Write the general antiderivative ∫ (8x³ − 6x + 5) dx using the reverse power, sum, and constant-multiple rules.",
      choices: [
        "24x² − 6 + C, applying the forward power rule to each polynomial term",
        "2x⁴ − 3x² + 5x, because a polynomial slope rule fixes one unique curve",
        "2x⁴ − 3x² + 5x + C, reversing the power rule term by term with + C",
      ],
      correct: 2,
      hint: "Raise each exponent by 1, divide each coefficient by that new exponent, give 5 an x, and include + C.",
    },
    practice: {
      prompt:
        "Determine the general antiderivative of f(x) = 3sin(x) − 5cos(x) + 4x, where x is measured in radians.",
      choices: [
        "3cos(x) − 5sin(x) + 2x² + C",
        "−3cos(x) − 5sin(x) + 2x² + C",
        "−3cos(x) + 5sin(x) + 2x² + C",
      ],
      correct: 1,
    },
    sort: {
      prompt:
        "Match each indefinite integral (with x in radians) to its exact general antiderivative.",
      pairs: [
        ["∫ (6x² + 2) dx", "2x³ + 2x + C"],
        ["∫ 4cos(x) dx", "4sin(x) + C"],
        ["∫ 4sin(x) dx", "−4cos(x) + C"],
        ["∫ (5x⁴ − 3x²) dx", "x⁵ − x³ + C"],
      ],
    },
    check: {
      prompt:
        "Find the specific function F(x) whose derivative is F′(x) = 6x² − 4x + 1 and which passes through (2, 15).",
      choices: [
        "F(x) = 2x³ − 2x² + x + 5",
        "F(x) = 2x³ − 2x² + x + 15",
        "F(x) = 2x³ − 2x² + x − 5",
      ],
      correct: 0,
    },
    reteach:
      "Build a reflexive verification habit: the moment you finish writing an antiderivative, differentiate your answer term by term to confirm it reproduces the integrand with exact coefficients and signs. Remember that integrating sin(x) introduces a negative sign (−cos(x)), while integrating cos(x) stays positive (+sin(x)). When solving an initial-value problem, substitute x = a into every term—including cos(0) = 1—before isolating C.",
    transfer: {
      setting: "In an automotive telemetry review",
      prompt:
        "A test vehicle's acceleration is a(t) = 6t − 2 m/s² with initial velocity v(0) = 8 m/s. Recover the velocity rule v(t) and compute its velocity at t = 3 seconds.",
      choices: [
        "v(t) = 3t² − 2t + 8, giving v(3) = 29 m/s",
        "v(t) = 3t² − 2t, giving v(3) = 21 m/s",
        "v(t) = 6t² − 2t + 8, giving v(3) = 56 m/s",
      ],
      correct: 0,
    },
    show: {
      prompt:
        "A curve has slope rule g′(x) = 4sin(x) + 3cos(x) − 2x (in radians) and passes through (0, 5). Find the exact equation for g(x).",
      choices: [
        "g(x) = −4cos(x) + 3sin(x) − x² + 5, setting C equal to the initial y-value 5",
        "g(x) = −4cos(x) + 3sin(x) − x² + 9, solving −4cos(0) + C = 5 to obtain C = 9",
        "g(x) = 4cos(x) − 3sin(x) − x² + 1, solving 4cos(0) + C = 5 to obtain C = 1",
      ],
      correct: 1,
      rubric: {
        what: "writing general antiderivatives of polynomial, sine, and cosine functions with + C and solving initial-value conditions",
        notYet:
          "Applies differentiation rules instead of reversing them, leaves off + C in general antiderivatives, or sets C equal to y(0) when cosine terms are nonzero.",
        partly:
          "Writes polynomial antiderivatives accurately with + C, yet flips the sign of ∫ sin(x) dx or slips when substituting nonzero cos(0) = 1.",
        yes: "Writes exact general antiderivatives for polynomials, sine, and cosine with + C, checks them by differentiation, and solves initial-value constants accurately.",
      },
    },
  },
};
