/**
 * Wave 4 authored skill lessons — High School Statistics & Probability (33 skills).
 *
 * Compiled together with `math-hs-geometry.mjs` into
 * `math-g9-geometry-stats-lessons-fall-2026.ts` by
 * `scripts/curriculum/k12-9-wave4-lesson-packs.mjs`.
 */
export const lessons = {
  // =========================================================================
  // CONDITIONAL PROBABILITY & THE RULES OF PROBABILITY (HSS.CP — 9 skills)
  // =========================================================================

  "ccss.math.hss.cp.a.1": {
    materials:
      "sample-space grid mats, Venn diagram overlays, colored outcome chips, and set-notation reference cards",
    teach:
      "A sample space S lists every single outcome that a chance process can produce, and any event is a subset of S. We combine events using three core set operations: the intersection A ∩ B holds outcomes in both A and B, the union A ∪ B holds outcomes in A, in B, or in both, and the complement Aᶜ holds every outcome in S that is not in A. Suppose a locker-code wheel shows S = {1, 2, 3, 4, 5, 6, 7, 8}, event E is even numbers {2, 4, 6, 8}, and event G is numbers greater than 5 {6, 7, 8}. Then E ∩ G = {6, 8}, E ∪ G = {2, 4, 6, 7, 8}, and (E ∪ G)ᶜ = {1, 3, 5}.",
    guided: {
      prompt:
        "A 10-slot routing wheel has sample space S = {1, 2, 3, 4, 5, 6, 7, 8, 9, 10}. Let E be the even numbers and F be the integers at least 7. Which subset equals the intersection E ∩ F?",
      choices: ["{8, 10}", "{2, 4, 6, 7, 8, 9, 10}", "{7, 9}"],
      correct: 0,
      hint: "List E = {2, 4, 6, 8, 10} and F = {7, 8, 9, 10}, then keep only the numbers appearing in both lists.",
    },
    practice: {
      prompt:
        "A 12-tube lab centrifuge holds numbered slots S = {1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12}. Let A be the factors of 12 and B be the odd integers. How many distinct outcomes belong to the union A ∪ B?",
      choices: [
        "12 outcomes, because 6 factors plus 6 odd integers fill the whole rotor",
        "10 outcomes, because 1 and 3 appear in both sets and are counted once",
        "8 outcomes, because only factors of 12 that are even combine with odd integers",
      ],
      correct: 1,
    },
    sort: {
      prompt:
        "For sample space S = {1, 2, 3, 4, 5, 6, 7, 8, 9, 10} with P = {2, 3, 5, 7} (primes) and G = {6, 7, 8, 9, 10}, match each set expression to its exact subset.",
      pairs: [
        ["P ∩ G", "{7}"],
        ["Pᶜ ∩ G", "{6, 8, 9, 10}"],
        ["P ∪ G", "{2, 3, 5, 6, 7, 8, 9, 10}"],
        ["(P ∪ G)ᶜ", "{1, 4}"],
      ],
    },
    check: {
      prompt:
        "A server logs eight status codes S = {A1, A2, A3, A4, B1, B2, B3, B4}. Let X be codes starting with A and Y be codes ending in an even digit. Which subset represents (X ∪ Y)ᶜ, the codes in neither X nor Y?",
      choices: [
        "{A2, A4}",
        "{B1, B2, B3, B4}",
        "{B1, B3}",
      ],
      correct: 2,
    },
    reteach:
      "Draw a rectangle for the entire sample space S and place every outcome inside one of four non-overlapping Venn regions: only A, only B, both A and B, or outside both circles. Point to the region before writing braces: 'and' (∩) means the overlapping center lens, 'or' (∪) means everything inside either circle, and complement (ᶜ) means everything outside the named region. Checking that the four region counts add back to the size of S catches dropped outcomes immediately.",
    transfer: {
      setting: "In an emergency-dispatch room",
      prompt:
        "A county maps six response zones S = {N1, N2, C1, C2, S1, S2}. Flood-watch zones are F = {N1, C1, S1} and high-wind zones are W = {N1, N2, S2}. Which zones belong to F ∩ Wᶜ (flood watch without high wind)?",
      choices: [
        "{C1, S1}",
        "{N1}",
        "{C2, N2, S2}",
      ],
      correct: 0,
    },
    show: {
      prompt:
        "A charity raffle prints tickets S = {1 through 15}. Let M be multiples of 3 and H be tickets numbered above 10. Identify the exact set Mᶜ ∩ H and its outcome count.",
      choices: [
        "{12, 15}, containing 2 outcomes",
        "{11, 13, 14}, containing 3 outcomes",
        "{11, 12, 13, 14, 15}, containing 5 outcomes",
      ],
      correct: 1,
      rubric: {
        what: "describing compound events as subsets, unions, intersections, and complements of a defined sample space",
        notYet:
          "Confuses union with intersection, omits elements from the sample space when forming a complement, or double-counts shared outcomes.",
        partly:
          "Forms basic unions and intersections accurately, yet drops boundary items or misreads combined expressions like Mᶜ ∩ H.",
        yes: "Represents subsets, unions, intersections, complements, and combined set expressions accurately across numerical and contextual sample spaces.",
      },
    },
  },

  "ccss.math.hss.cp.a.2": {
    materials:
      "probability-product test mats, joint-event area grids, four-function calculators, and independence decision cards",
    teach:
      "Two events A and B are statistically independent if and only if their joint probability equals the product of their individual probabilities: P(A ∩ B) = P(A) × P(B). When the observed joint probability matches that product, knowing one event occurred carries no information about the other. Notice an essential contrast: two mutually exclusive events with nonzero probabilities have P(A ∩ B) = 0, while P(A) × P(B) > 0, so they are always dependent because one prevents the other. For example, if P(solar inverter fault) = 0.20, P(battery alert) = 0.30, and P(both) = 0.06, then 0.20 × 0.30 = 0.06 confirms independence.",
    guided: {
      prompt:
        "A cloud cluster records P(high CPU load) = 0.25, P(disk warning) = 0.40, and P(both simultaneously) = 0.10. Use the product test to judge whether these two alerts are independent.",
      choices: [
        "Dependent, because 0.25 + 0.40 = 0.65 does not equal 0.10",
        "Independent, because 0.25 × 0.40 = 0.10 matches the joint probability",
        "Dependent, because a nonzero joint probability means the events are linked",
      ],
      correct: 1,
      hint: "Multiply P(high CPU load) by P(disk warning) and compare that product directly to the given joint value 0.10.",
    },
    practice: {
      prompt:
        "On a bottling line, P(label skew) = 0.15, P(cap seal leak) = 0.20, and P(label skew and cap seal leak) = 0.06. What does the product characterization show?",
      choices: [
        "Independent, because 0.06 is smaller than both 0.15 and 0.20",
        "Mutually exclusive, because neither defect reaches 0.50",
        "Dependent, because 0.15 × 0.20 = 0.03 while the joint chance is twice as high at 0.06",
      ],
      correct: 2,
    },
    sort: {
      prompt:
        "Apply P(A) × P(B) against P(A ∩ B) to match each probability triple to its exact classification.",
      pairs: [
        ["P(A) = 0.50, P(B) = 0.30, P(A ∩ B) = 0.15", "Independent events"],
        ["P(A) = 0.40, P(B) = 0.25, P(A ∩ B) = 0.18", "Dependent (occur together more often than predicted)"],
        ["P(A) = 0.35, P(B) = 0.20, P(A ∩ B) = 0.00", "Dependent (mutually exclusive events)"],
        ["P(A) = 0.60, P(B) = 0.45, P(A ∩ B) = 0.27", "Independent events"],
      ],
    },
    check: {
      prompt:
        "Two quality checks M and N have probabilities P(M) = 5/8 and P(N) = 2/5. What joint probability P(M ∩ N) would make M and N independent?",
      choices: [
        "1/4 (or 0.25)",
        "7/13 (or about 0.54)",
        "41/40 (impossible as a probability)",
      ],
      correct: 0,
    },
    reteach:
      "Treat the product P(A) × P(B) as a benchmark called the 'independence prediction.' First multiply the two marginal probabilities—do not add them—and write that benchmark down. Next compare your benchmark to the actual joint probability P(A ∩ B): an exact match signals independence, whereas any gap (higher, lower, or zero for mutually exclusive events) signals dependence.",
    transfer: {
      setting: "In a cybersecurity operations center",
      prompt:
        "Telemetry shows P(phishing email) = 0.12, P(unfamiliar login IP) = 0.30, and P(both on the same account) = 0.09. Are these security flags independent?",
      choices: [
        "Yes, because 0.12 and 0.30 are both larger than the joint rate 0.09",
        "No, because 0.12 × 0.30 = 0.036 does not match the joint rate 0.09",
        "Yes, because the difference 0.30 − 0.12 = 0.18 exceeds the rate 0.09",
      ],
      correct: 1,
    },
    show: {
      prompt:
        "In a blood-bank registry, P(Type A) = 0.40 and P(Type B) = 0.10, and no single donor can hold both Type A and Type B simultaneously, so P(A ∩ B) = 0. Decide whether Type A and Type B are independent using the product test.",
      choices: [
        "Independent, because having zero overlap prevents one type from affecting the other",
        "Independent, because 0.40 + 0.10 = 0.50 is under 1.00",
        "Dependent, because P(A) × P(B) = 0.04 whereas P(A ∩ B) = 0",
      ],
      correct: 2,
      rubric: {
        what: "testing event independence using the product characterization P(A ∩ B) = P(A) × P(B)",
        notYet:
          "Adds probabilities instead of multiplying them, or assumes mutually exclusive events must be independent because they share no outcomes.",
        partly:
          "Multiplies P(A) × P(B) accurately for simple decimals, yet hesitates when interpreting nonzero discrepancies or mutually exclusive events.",
        yes: "Computes P(A) × P(B) cleanly, compares it directly to P(A ∩ B), and distinguishes independence from mutual exclusivity.",
      },
    },
  },

  "ccss.math.hss.cp.a.3": {
    materials:
      "conditional-probability formula cards, shaded subset strips, branch-tree boards, and calculators",
    teach:
      "The conditional probability of A given B, written P(A | B), equals P(A ∩ B) / P(B) whenever P(B) > 0. Dividing by P(B) shrinks our reference universe to only those outcomes where B has occurred and measures the share of B that also satisfies A. Through this lens, independence means learning B leaves A's chance untouched: P(A | B) = P(A) and P(B | A) = P(B). For example, if P(rain) = 0.30, P(late train) = 0.15, and P(late train and rain) = 0.09, then P(late train | rain) = 0.09 / 0.30 = 0.30—double the baseline 0.15, proving the events are dependent.",
    guided: {
      prompt:
        "At a regional rail hub, P(delayed departure) = 0.18, P(heavy fog) = 0.30, and P(delayed and heavy fog) = 0.12. Compute the conditional probability P(delayed | heavy fog).",
      choices: [
        "0.054, found by multiplying 0.18 by 0.30",
        "0.67, found by dividing 0.12 by 0.18",
        "0.40, found by dividing 0.12 by 0.30",
      ],
      correct: 2,
      hint: "The event after the vertical bar (heavy fog) defines the new denominator: divide P(delayed and heavy fog) by P(heavy fog).",
    },
    practice: {
      prompt:
        "On a streaming service, P(watches documentaries) = 0.32, P(watches sci-fi) = 0.50, and P(watches both) = 0.16. Compute P(documentaries | sci-fi) and state what it tells you about independence.",
      choices: [
        "0.32; independent because P(documentaries | sci-fi) equals P(documentaries)",
        "0.50; dependent because half of viewers watch sci-fi",
        "0.16; dependent because 0.16 is smaller than 0.32",
      ],
      correct: 0,
    },
    sort: {
      prompt:
        "Match each conditional-probability expression or equation to its exact statistical meaning.",
      pairs: [
        ["P(A ∩ B) / P(B)", "Probability of A restricted to the condition that B occurs"],
        ["P(A ∩ B) / P(A)", "Probability of B restricted to the condition that A occurs"],
        ["P(A | B) = P(A)", "Events A and B are independent"],
        ["P(A | B) > P(A)", "Knowing B raises the likelihood of A (dependent)"],
      ],
    },
    check: {
      prompt:
        "In a clinic screening dataset, P(positive screen) = 0.15, P(condition present) = 0.10, and P(condition present and positive screen) = 0.09. What is P(condition present | positive screen)?",
      choices: [
        "0.90",
        "0.60",
        "0.015",
      ],
      correct: 1,
    },
    reteach:
      "Read the vertical bar '|' out loud as 'given that.' Whichever event sits to the right of the bar becomes the denominator because you are zooming exclusively into that subgroup. After computing P(A | B) = P(A ∩ B) / P(B), place the result next to the unconditional P(A): if the two numbers match, knowing B gave zero new predictive leverage and the events are independent; if they differ, the events are dependent.",
    transfer: {
      setting: "In an e-commerce fraud audit",
      prompt:
        "Across online orders, P(chargeback) = 0.04, P(express shipping) = 0.25, and P(chargeback and express shipping) = 0.03. Calculate P(chargeback | express shipping) and judge independence.",
      choices: [
        "0.75; dependent because three-quarters of chargebacks use express shipping",
        "0.01; independent because 0.04 × 0.25 = 0.01",
        "0.12; dependent because express orders have triple the baseline 0.04 chargeback rate",
      ],
      correct: 2,
    },
    show: {
      prompt:
        "In a biochemistry assay, P(enzyme active) = 0.45, P(buffer pH > 7) = 0.60, and P(enzyme active and buffer pH > 7) = 0.27. Find P(enzyme active | buffer pH > 7) and determine whether enzyme activity is independent of buffer pH > 7.",
      choices: [
        "0.45; independent because P(active | pH > 7) matches the overall rate 0.45",
        "0.60; dependent because 0.27 / 0.45 = 0.60 exceeds 0.45",
        "0.27; dependent because 0.27 is smaller than both 0.45 and 0.60",
      ],
      correct: 0,
      rubric: {
        what: "computing conditional probability P(A | B) = P(A ∩ B) / P(B) and testing independence via P(A | B) = P(A)",
        notYet:
          "Places P(A) instead of P(B) in the denominator, confuses joint probability with conditional probability, or multiplies instead of dividing.",
        partly:
          "Computes P(A ∩ B) / P(B) accurately in one direction, yet swaps numerator and denominator or omits comparing P(A | B) to P(A) for independence.",
        yes: "Selects the conditioned event as denominator, computes P(A | B) accurately, and interprets equality or discrepancy with P(A) to judge independence.",
      },
    },
  },

  "ccss.math.hss.cp.a.4": {
    materials:
      "two-way contingency table boards, row-and-column highlighter strips, fraction-to-percent charts, and calculators",
    teach:
      "A two-way frequency table organizes observed counts across two categorical variables and acts as a concrete empirical sample space. To approximate P(A | B) from a table, locate the row or column matching condition B, use that row or column total as the denominator, and put the overlapping cell count in the numerator. Comparing P(A | B) across every level of B tests independence: if the conditional probabilities are equal (or nearly identical up to sampling variation), the variables are approximately independent; wide gaps signal dependence. For instance, if 36 of 60 robotics seniors (60%) and 24 of 40 non-robotics seniors (60%) take calculus, course choice is independent of robotics.",
    guided: {
      prompt:
        "A hospital table tracks 200 patients: 80 received Protocol X (60 recovered within 5 days, 20 did not) and 120 received Protocol Y (66 recovered within 5 days, 54 did not). What are P(recovered | Protocol X) and P(recovered | Protocol Y)?",
      choices: [
        "0.75 for Protocol X and 0.55 for Protocol Y",
        "0.30 for Protocol X and 0.33 for Protocol Y",
        "0.48 for Protocol X and 0.52 for Protocol Y",
      ],
      correct: 0,
      hint: "Divide each recovery cell by its own protocol row total: 60 / 80 for Protocol X and 66 / 120 for Protocol Y.",
    },
    practice: {
      prompt:
        "A municipal survey of 250 voters records 150 renters (90 favor a transit bond, 60 oppose) and 100 homeowners (60 favor, 40 oppose). Are housing status and bond support independent in this table?",
      choices: [
        "Dependent, because 90 favoring renters outnumber 60 favoring homeowners",
        "Independent, because 90/150 = 60% of renters and 60/100 = 60% of homeowners favor the bond",
        "Dependent, because renters represent 60% of the sample while homeowners represent 40%",
      ],
      correct: 1,
    },
    sort: {
      prompt:
        "A battery audit inspects 200 cells: Factory A made 120 cells (18 defective, 102 passing) and Factory B made 80 cells (12 defective, 68 passing). Match each probability expression to its exact decimal.",
      pairs: [
        ["P(defective | Factory A)", "0.15"],
        ["P(Factory A | defective)", "0.60"],
        ["P(Factory B and passing)", "0.34"],
        ["P(passing | Factory B)", "0.85"],
      ],
    },
    check: {
      prompt:
        "An airline logs 300 departures: 180 morning flights (150 on time, 30 delayed) and 120 evening flights (70 on time, 50 delayed). Given that a randomly selected flight was delayed, what is the probability it was an evening flight?",
      choices: [
        "50/120 (about 41.7%)",
        "50/300 (about 16.7%)",
        "50/80 (exactly 62.5%)",
      ],
      correct: 2,
    },
    reteach:
      "Cover all rows or columns outside the stated condition with a sheet of paper so only the conditioned subgroup remains visible. That visual mask guarantees you pick the right denominator: for P(Evening | Delayed), mask everything except the Delayed column (30 + 50 = 80 flights) and read 50 out of 80. Never compare raw cell counts across uneven group sizes—always convert to conditional percentages before judging independence.",
    transfer: {
      setting: "In a municipal water-quality lab",
      prompt:
        "Technicians test 240 county wells: 160 shallow wells (40 exceed the nitrate threshold) and 80 deep wells (8 exceed the threshold). What do conditional probabilities reveal about well depth and nitrate risk?",
      choices: [
        "Dependent: 25% of shallow wells exceed the threshold versus 10% of deep wells",
        "Independent: fewer than half of the wells in each category exceed the threshold",
        "Dependent: 40 shallow wells is five times 8 deep wells, so risk is 40% versus 8%",
      ],
      correct: 0,
    },
    show: {
      prompt:
        "A recruiter's two-way table summarizes 400 engineering applicants: 240 completed an internship (144 received an interview) and 160 had no internship (96 received an interview). Compute both conditional interview probabilities and judge independence.",
      choices: [
        "36% with internship vs. 24% without; dependent because internship applicants earned more interviews",
        "60% with internship vs. 60% without; independent because both groups have the same interview rate",
        "60% with internship vs. 40% without; dependent because 240 out of 400 applicants had internships",
      ],
      correct: 1,
      rubric: {
        what: "approximating conditional probabilities from two-way frequency tables and determining whether two categorical variables are independent",
        notYet:
          "Uses the grand total for every fraction or concludes dependence solely because raw cell counts differ across unequal row totals.",
        partly:
          "Computes row conditional fractions accurately, yet flips column conditioning (such as P(Row | Column)) or misstates the independence verdict.",
        yes: "Extracts accurate row and column conditional probabilities from two-way tables and compares conditional rates cleanly to assess independence.",
      },
    },
  },

  "ccss.math.hss.cp.a.5": {
    materials:
      "headline-audit cards, conditional-direction flip mats, everyday probability scenarios, and group-identifier highlighters",
    teach:
      "In everyday language, conditional probabilities hide behind phrasing like 'among,' 'of those who,' or 'if a person has.' Switching which group serves as the baseline completely changes the meaning: 'the chance someone carries an umbrella given it is raining' is high, whereas 'the chance it is raining given someone carries an umbrella' can be much lower on a sunny afternoon after morning showers. Saying two real-world events are independent means knowing one fact gives no reason to revise your expectation of the other—unlike dependent situations where a clue shifts the odds noticeably.",
    guided: {
      prompt:
        "Traffic data show two facts: (1) among drivers cited for speeding, 35% had an accident within two years; (2) among drivers who had an accident, 20% had a recent speeding citation. Which statement expresses P(accident | speeding citation)?",
      choices: [
        "20% of all licensed drivers receive speeding citations each year",
        "35% of drivers cited for speeding have an accident within two years",
        "20% of drivers who had an accident also held a recent speeding citation",
      ],
      correct: 1,
      hint: "In P(accident | speeding citation), the group we restrict attention to is drivers who received a speeding citation.",
    },
    practice: {
      prompt:
        "An allergy clinic reports that 92% of patients with a tree-nut allergy test positive on a skin screen, while only 28% of everyone who tests positive actually has the allergy. If a patient just got a positive screen, which percentage answers their question 'How likely is it that I truly have the allergy?'",
      choices: [
        "92%, because that is the test's detection rate on allergic patients",
        "60%, because the midpoint of 92% and 28% balances both clinic rates",
        "28%, because that rate conditions on receiving a positive test",
      ],
      correct: 2,
    },
    sort: {
      prompt:
        "In a university cohort (H = honors track, S = lives in campus housing), match each plain-English description to its probability notation.",
      pairs: [
        ["The share of campus-housing students who are on the honors track", "P(H | S)"],
        ["The share of honors-track students who live in campus housing", "P(S | H)"],
        ["The share of the entire cohort who are both honors and in campus housing", "P(H ∩ S)"],
        ["The share of the entire cohort who are on the honors track", "P(H)"],
      ],
    },
    check: {
      prompt:
        "A student flips a fair coin to decide whether to study math or history first, then draws a random card from a freshly shuffled deck for a club game. In everyday terms, why are the coin outcome and the drawn card suit independent?",
      choices: [
        "Knowing the coin landed heads gives no information that changes the 1/4 chance of drawing a heart",
        "The coin and the deck cannot happen on the same afternoon, making them mutually exclusive",
        "Both experiments use equal probabilities of 1/2 for every possible outcome",
      ],
      correct: 0,
    },
    reteach:
      "Translate every everyday probability sentence into a two-part frame: 'Out of [GROUP], what share has [TRAIT]?' The bracketed [GROUP] always goes after the vertical bar. Practice flipping the two brackets on the same pair of facts—'Out of dogs, how many have four legs?' (nearly 100%) versus 'Out of four-legged animals, how many are dogs?' (small fraction)—so you never confuse P(A | B) with P(B | A) in news reports or medical results.",
    transfer: {
      setting: "In a journalism fact-check",
      prompt:
        "A wildfire briefing notes that 70% of county brush fires begin within half a mile of a road. A blog rewrites this as '70% of roadside parcels will catch fire this season.' What conceptual mistake did the blog make?",
      choices: [
        "It rounded 70% upward instead of using a sample proportion",
        "It swapped P(near a road | brush fire) with P(brush fire | near a road)",
        "It treated wildfire location and season length as independent events",
      ],
      correct: 1,
    },
    show: {
      prompt:
        "A consumer lab reports that 18% of all surveyed smartphones have degraded batteries, whereas 48% of surveyed smartphones older than three years have degraded batteries. Explain what comparing these two figures shows in everyday language.",
      choices: [
        "Battery wear and phone age are independent because more than half of old phones still work well",
        "48% of all degraded batteries come from phones under three years old",
        "Battery wear depends on phone age because knowing a phone exceeds three years lifts its degradation chance from 18% to 48%",
      ],
      correct: 2,
      rubric: {
        what: "explaining conditional probability, conditioning direction, and independence in everyday language",
        notYet:
          "Treats P(A | B) and P(B | A) as interchangeable statements or leaves unclear which reference group a reported percentage describes.",
        partly:
          "Identifies the conditioned group in simple sentences, yet struggles to articulate why comparing P(A | B) to P(A) reveals dependence in context.",
        yes: "Distinguishes P(A | B) from P(B | A) clearly in everyday scenarios and explains independence or dependence in plain contextual terms.",
      },
    },
  },

  "ccss.math.hss.cp.b.6": {
    materials:
      "two-dice outcome grids, Venn-count mats, standard 52-card decks, and reduced-sample-space overlays",
    teach:
      "When outcomes in a sample space are equally likely—or counted cleanly in a Venn diagram—we compute P(A | B) directly as the fraction of B's outcomes that also lie in A: n(A ∩ B) / n(B). First restrict your count strictly to the outcomes inside B; ignore everything outside B. Then count how many of those surviving outcomes also satisfy A. For example, when rolling one fair six-sided die, knowing the roll is greater than 2 leaves four equally likely outcomes {3, 4, 5, 6}, of which two ({4, 6}) are even, giving P(even | > 2) = 2/4 = 1/2.",
    guided: {
      prompt:
        "Two fair six-sided dice are rolled. Given that the sum of the two faces is 8, what fraction of those outcomes have both dice showing even numbers?",
      choices: [
        "3/36 (or 1/12)",
        "5/36",
        "3/5",
      ],
      correct: 2,
      hint: "List all ordered pairs summing to 8: (2,6), (3,5), (4,4), (5,3), (6,2). Count how many of those 5 pairs have two even numbers.",
    },
    practice: {
      prompt:
        "In a robotics club of 90 students, 42 program in Python, 35 design CAD parts, and 14 do both. If one Python programmer is chosen at random, what is the probability that student also designs CAD parts?",
      choices: [
        "14/42, which simplifies to 1/3",
        "14/90, which simplifies to 7/45",
        "14/35, which simplifies to 2/5",
      ],
      correct: 0,
    },
    sort: {
      prompt:
        "One card is drawn at random from a standard 52-card deck (12 face cards: J, Q, K in four suits). Match each restricted-group probability to its exact simplified fraction.",
      pairs: [
        ["P(King | face card)", "1/3"],
        ["P(heart | red card)", "1/2"],
        ["P(Ace | spade)", "1/13"],
        ["P(even number 2–10 | black card)", "5/13"],
      ],
    },
    check: {
      prompt:
        "Three fair coins are tossed, producing 8 equally likely sequences. Given that at least two heads appear, what is the probability that all three tosses are heads?",
      choices: [
        "1/8",
        "1/4",
        "1/3",
      ],
      correct: 1,
    },
    reteach:
      "Cross out every outcome that violates the given condition before forming any fraction. For the three-coin toss given 'at least two heads,' only {HHH, HHT, HTH, THH} survive—your denominator immediately becomes 4, not 8. Similarly, in a Venn diagram with 'given Python,' point only to the entire Python circle (42 students, including the 14 in the overlap) as your denominator and put the overlap (14) on top.",
    transfer: {
      setting: "In an optics quality lab",
      prompt:
        "Technicians inspect 150 eyeglasses lenses: 45 carry an anti-glare layer, 30 carry scratch resistance, and 18 carry both treatments. Given that a selected lens has scratch resistance, what percentage also has an anti-glare layer?",
      choices: [
        "12%, because 18 out of 150 lenses carry both treatments",
        "40%, because 18 out of 45 anti-glare lenses carry scratch resistance",
        "60%, because 18 out of 30 scratch-resistant lenses also have anti-glare",
      ],
      correct: 2,
    },
    show: {
      prompt:
        "An integer is selected uniformly from {1 through 20}. Given that the chosen integer is a multiple of 3, compute the exact probability that it is also even.",
      choices: [
        "1/2, because 3 of the 6 multiples of 3 ({6, 12, 18}) are even",
        "3/20, because three integers from 1 to 20 are multiples of 6",
        "3/10, because 3 of the 10 even integers are multiples of 3",
      ],
      correct: 0,
      rubric: {
        what: "calculating conditional probability as the fraction of conditioned outcomes satisfying a target event",
        notYet:
          "Divides the overlap count by the full unconditioned sample space size rather than the restricted condition count.",
        partly:
          "Identifies the reduced outcome set accurately, yet miscounts boundary outcomes or swaps the condition and target circles in Venn problems.",
        yes: "Restricts the sample space cleanly to the conditioned subset and computes accurate reduced fractions and contextual interpretations.",
      },
    },
  },

  "ccss.math.hss.cp.b.7": {
    materials:
      "overlapping Venn-region tiles, inclusion-exclusion strip cards, probability number lines, and calculators",
    teach:
      "The Addition Rule gives the probability that at least one of two events occurs: P(A ∪ B) = P(A) + P(B) − P(A ∩ B). Adding P(A) and P(B) directly counts every outcome in the overlap A ∩ B twice, so subtracting P(A ∩ B) once restores an exact single count. If A and B are mutually exclusive, their overlap is 0 and the rule simplifies to P(A) + P(B). You can also rearrange the same identity to solve for an unknown overlap: P(A ∩ B) = P(A) + P(B) − P(A ∪ B). For example, if 55% of commuters take rail, 35% use a bike share, and 15% use both, then 55% + 35% − 15% = 75% use at least one.",
    guided: {
      prompt:
        "A smart-home sensor log shows P(motion alert) = 0.34, P(sound alert) = 0.28, and P(both motion and sound alerts) = 0.11. Use the Addition Rule to find P(motion or sound alert).",
      choices: [
        "0.51",
        "0.62",
        "0.73",
      ],
      correct: 0,
      hint: "Add P(motion) + P(sound) first, then subtract the overlap 0.11 once so dual alerts are not counted twice.",
    },
    practice: {
      prompt:
        "At a recreation center, 58% of members use free weights, 46% use cardio machines, and 82% use at least one of the two areas. What percentage of members use both free weights and cardio machines?",
      choices: [
        "18%",
        "22%",
        "36%",
      ],
      correct: 1,
    },
    sort: {
      prompt:
        "Apply the Addition Rule and complement logic to match each probability setup to its exact resulting value.",
      pairs: [
        ["P(A) = 0.45, P(B) = 0.35, P(A ∩ B) = 0.12 → find P(A ∪ B)", "0.68"],
        ["P(A) = 0.40, P(B) = 0.25, mutually exclusive → find P(A ∪ B)", "0.65"],
        ["P(A) = 0.60, P(B) = 0.50, P(A ∪ B) = 0.85 → find P(A ∩ B)", "0.25"],
        ["P(A) = 0.50, P(B) = 0.30, P(A ∩ B) = 0.10 → find P(neither A nor B)", "0.30"],
      ],
    },
    check: {
      prompt:
        "One card is drawn at random from a standard 52-card deck (13 diamonds, 12 face cards, including 3 diamond face cards). What is the probability of drawing a diamond or a face card?",
      choices: [
        "25/52 (diamonds plus face cards)",
        "19/52 (diamonds plus face cards minus 6)",
        "11/26 (22/52 after removing overlap)",
      ],
      correct: 2,
    },
    reteach:
      "Lay two translucent colored strips over a Venn diagram—blue for A and yellow for B—so the overlap turns green. Adding P(A) + P(B) stacks two layers of paint on the green lens; peeling off one layer (− P(A ∩ B)) leaves an even single coat across the entire union. When a problem gives P(neither) instead of P(A ∪ B), first compute P(A ∪ B) = 1 − P(neither), then substitute into the Addition Rule.",
    transfer: {
      setting: "In a regional grid forecast",
      prompt:
        "During August heat waves, utility models estimate P(wind shortfall) = 0.24, P(transformer overload) = 0.19, and P(both events) = 0.07. What is the probability that at least one grid stress event occurs?",
      choices: [
        "0.36",
        "0.43",
        "0.50",
      ],
      correct: 0,
    },
    show: {
      prompt:
        "In a community college survey, P(takes morning classes) = 0.65, P(works part-time) = 0.52, and P(neither) = 0.12. Compute the probability that a randomly selected student both takes morning classes and works part-time.",
      choices: [
        "0.05",
        "0.29",
        "0.17",
      ],
      correct: 1,
      rubric: {
        what: "applying the Addition Rule P(A ∪ B) = P(A) + P(B) − P(A ∩ B) and solving for unions or overlaps in context",
        notYet:
          "Adds P(A) + P(B) without subtracting the overlap (sometimes exceeding 1) or adds the overlap twice instead of subtracting it.",
        partly:
          "Computes P(A ∪ B) accurately when given the overlap, yet slips when rearranging to find P(A ∩ B) or converting P(neither) into P(A ∪ B).",
        yes: "Applies the Addition Rule fluently in forward and reverse directions, avoids double-counting overlaps, and interprets results in context.",
      },
    },
  },

  "ccss.math.hss.cp.b.8": {
    materials:
      "two-stage probability tree mats, without-replacement token bags, fraction-multiplication strips, and calculators",
    teach:
      "The General Multiplication Rule states that P(A ∩ B) = P(A) × P(B | A) = P(B) × P(A | B). Unlike the special product rule for independent events, this rule works even when the second stage depends on the first—such as drawing items without replacement or passing sequential reliability gates. On a probability tree, label the first branch with P(A) and the second branch with the updated conditional chance P(B | A), then multiply along the path. For example, drawing two aces without replacement from 52 cards has probability (4/52) × (3/51) = 12/2,652 = 1/221.",
    guided: {
      prompt:
        "A circuit bin holds 12 resistors: 9 pass tolerance and 3 are out of spec. Two resistors are drawn sequentially without replacement. Use the General Multiplication Rule to find the probability that both pass tolerance.",
      choices: [
        "9/16 (found by computing (9/12) × (9/12))",
        "6/11 (found by computing (9/12) × (8/11))",
        "17/23 (found by adding numerators and denominators)",
      ],
      correct: 1,
      hint: "After the first passing resistor is removed, 8 passing resistors remain out of 11 total resistors left in the bin.",
    },
    practice: {
      prompt:
        "In a mountain corridor during January, P(snowstorm) = 0.35. Given that a snowstorm hits, the probability of a tire-chain mandate is 0.80. What is the probability of experiencing both a snowstorm and a tire-chain mandate?",
      choices: [
        "0.4375",
        "0.55",
        "0.28",
      ],
      correct: 2,
    },
    sort: {
      prompt:
        "Use the General Multiplication Rule to match each dependent two-stage event to its exact joint probability.",
      pairs: [
        ["Draw 2 red chips without replacement from 5 red and 5 blue", "2/9"],
        ["P(rain) = 0.40 and P(bus late | rain) = 0.75 → P(rain and late)", "0.30"],
        ["Draw 1st red then 2nd blue without replacement from 4 red, 6 blue", "4/15"],
        ["P(pass written) = 0.80 and P(pass road | written) = 0.90 → P(both)", "0.72"],
      ],
    },
    check: {
      prompt:
        "A forensics kit contains 10 cotton swabs: 4 test positive and 6 test negative. Two swabs are selected in order without replacement. What is the probability that the first is positive and the second is negative?",
      choices: [
        "4/15 (from (4/10) × (6/9))",
        "6/25 (from (4/10) × (6/10))",
        "2/15 (from (4/10) × (3/9))",
      ],
      correct: 0,
    },
    reteach:
      "Sketch a two-step branch tree whenever events unfold in sequence. Write the starting counts in parentheses next to the first node, then explicitly decrement the total (and the chosen category, if matching) at the second node before writing the second fraction. Multiply across the branches—never reuse the original denominator when sampling without replacement.",
    transfer: {
      setting: "In an aerospace launch checklist",
      prompt:
        "Telemetry estimates P(booster valve clears cold check) = 0.90; given the valve clears, P(ignition clears without hold) = 0.85. What is the joint probability that both gates clear cleanly?",
      choices: [
        "0.944",
        "0.765",
        "0.875",
      ],
      correct: 1,
    },
    show: {
      prompt:
        "A study deck holds 15 cards: 6 physics prompts and 9 chemistry prompts. Two cards are dealt one after another without replacement. Compute the exact probability that both dealt cards are physics prompts.",
      choices: [
        "4/25",
        "2/5",
        "1/7",
      ],
      correct: 2,
      rubric: {
        what: "applying the General Multiplication Rule P(A ∩ B) = P(A) × P(B | A) to dependent and sequential probability models",
        notYet:
          "Keeps the denominator unchanged on without-replacement draws or adds branch probabilities instead of multiplying along the path.",
        partly:
          "Updates the total denominator on the second stage, yet slips on whether the numerator also decrements when drawing two different categories.",
        yes: "Updates conditional probabilities accurately after the first stage and computes simplified joint probabilities using P(A) × P(B | A).",
      },
    },
  },

  "ccss.math.hss.cp.b.9": {
    materials:
      "permutation-vs-combination decision mats, factorial cancellation strips, role-vs-committee cards, and scientific calculators",
    teach:
      "When compound events involve selecting r items without replacement from n distinct items, first decide whether order matters. If distinct positions or roles matter (like president, vice president, treasurer), count ordered arrangements with permutations: nPr = n! / (n − r)!. If only group membership matters (like a 3-person committee), divide out the r! rearrangements using combinations: nCr = n! / [r!(n − r)!]. Compute probabilities by dividing favorable counts by total equally likely counts—for example, selecting 2 seniors from 4 seniors and 5 juniors on a 2-person committee gives C(4,2) / C(9,2) = 6 / 36 = 1/6.",
    guided: {
      prompt:
        "A debate squad of 8 students (5 juniors and 3 seniors) randomly selects a 3-person committee with identical duties. What is the probability that all 3 committee members are juniors?",
      choices: [
        "5/8, because five of the eight squad members are juniors",
        "10/336, by using combinations on top and permutations on bottom",
        "5/28, computed as C(5,3) / C(8,3) = 10 / 56",
      ],
      correct: 2,
      hint: "Because committee roles are identical, order does not matter: divide C(5,3) favorable junior committees by C(8,3) total committees.",
    },
    practice: {
      prompt:
        "Six robotics prototypes (A, B, C, D, E, F) are assigned at random to testing slots 1, 2, and 3 (distinct time slots). What is the probability that A tests 1st, B tests 2nd, and C tests 3rd?",
      choices: [
        "1/120, because there is 1 target ordering out of 6P3 = 6 × 5 × 4 = 120",
        "1/20, because there is 1 target group out of C(6,3) = 20",
        "1/18, because three slots out of six prototypes multiply to 18",
      ],
      correct: 0,
    },
    sort: {
      prompt:
        "Determine whether order matters in each counting task and match it to its exact count.",
      pairs: [
        ["Assign Gold and Silver medals among 7 finalists (7P2)", "42 ordered outcomes"],
        ["Pick 2 equal lab partners from 7 students (7C2)", "21 unordered groups"],
        ["Choose 3 committee members from 6 volunteers (6C3)", "20 unordered groups"],
        ["Fill 1st, 2nd, and 3rd speaker slots from 5 finalists (5P3)", "60 ordered outcomes"],
      ],
    },
    check: {
      prompt:
        "An auditor inspects 9 water vials (4 contaminated and 5 clean) by drawing 2 vials together at random. What is the probability of selecting exactly 1 contaminated vial and 1 clean vial?",
      choices: [
        "9/36 (or 1/4)",
        "5/9 (from [C(4,1) × C(5,1)] / C(9,2) = 20/36)",
        "4/9 (from (4/9) × (5/8) without accounting for either order)",
      ],
      correct: 1,
    },
    reteach:
      "Run the 'swap test' before picking a formula: imagine swapping two selected people—does the outcome change? Swapping President Maya and Treasurer Liam creates a brand-new slate, so order matters (use nPr). Swapping two equal members of a cleanup crew leaves the exact same crew, so order does not matter (use nCr). Always match the counting model in numerator and denominator: combinations over combinations, or permutations over permutations.",
    transfer: {
      setting: "In a music-festival scheduling office",
      prompt:
        "Ten bands (4 jazz and 6 indie) enter a random lottery for 3 identical evening showcase spots. What is the probability that 2 jazz bands and 1 indie band win the spots?",
      choices: [
        "3/20 (or 0.15)",
        "1/10 (or 0.10)",
        "3/10 (or 0.30)",
      ],
      correct: 2,
    },
    show: {
      prompt:
        "Five finalists—including Maya and Liam—are randomly placed into 3 ordered panel positions: opening, middle, and closing. Compute the probability that Maya opens and Liam closes.",
      choices: [
        "1/20, because 3 ordered panels fit (3 choices for middle) out of 5P3 = 60",
        "1/10, because 1 unordered trio fits out of C(5,3) = 10",
        "1/60, because only one single panel arrangement puts Maya first and Liam last",
      ],
      correct: 0,
      rubric: {
        what: "choosing between permutations and combinations to count compound outcomes and compute exact probabilities",
        notYet:
          "Uses permutations when order is irrelevant (or vice versa), mixes nPr and nCr between numerator and denominator, or adds subgroup counts instead of multiplying.",
        partly:
          "Computes nPr and nCr accurately in isolation, yet forgets to multiply subgroup combinations like C(4,2) × C(6,1) or miscounts remaining open slots.",
        yes: "Identifies order sensitivity cleanly, counts favorable and total outcomes with matching models, and computes simplified compound probabilities.",
      },
    },
  },

  // =========================================================================
  // MAKING INFERENCES & JUSTIFYING CONCLUSIONS (HSS.IC — 6 skills)
  // =========================================================================

  "ccss.math.hss.ic.a.1": {
    materials:
      "population-vs-sample role cards, random-digit tables, sampling-bias case briefs, and parameter symbol cards",
    teach:
      "Statistical inference uses a summary calculated from a random sample (a statistic, such as sample mean x̄ or sample proportion p̂) to estimate an unknown numerical feature of an entire target group (a population parameter, such as population mean μ or population proportion p). Because checking every individual in a large population is rarely feasible, random selection gives every population unit a known, unbiased chance of inclusion. Non-random methods—like convenience polling outside one store or optional online click polls—introduce systematic selection bias so their statistics cannot validly generalize to the full population.",
    guided: {
      prompt:
        "A public library randomly selects 400 cardholders out of 28,000 registered patrons and finds that 62% support extended Sunday hours. Which option accurately names the population parameter and the sample statistic?",
      choices: [
        "Parameter: true proportion of all 28,000 cardholders supporting Sunday hours; Statistic: 62% from the 400 sampled",
        "Parameter: the 400 randomly selected cardholders; Statistic: all 28,000 registered patrons",
        "Parameter: 62% from the survey; Statistic: the unknown approval rate among the 28,000 patrons",
      ],
      correct: 0,
      hint: "Pair 'P' with 'P' (Population → Parameter, usually unknown) and 'S' with 'S' (Sample → Statistic, calculated from data).",
    },
    practice: {
      prompt:
        "A high-school paper places an optional poll banner on its athletics webpage asking whether to expand stadium lighting; 310 visitors vote, with 78% answering yes. Why cannot 78% be generalized reliably to all 1,800 students?",
      choices: [
        "310 responses is mathematically too small unless at least half of the 1,800 students vote",
        "Voluntary visitors to an athletics page self-select and overrepresent sports enthusiasts, causing bias",
        "Proportions above 75% require a controlled laboratory experiment rather than a survey",
      ],
      correct: 1,
    },
    sort: {
      prompt:
        "In a county transit study of licensed drivers, match each element to its exact statistical role.",
      pairs: [
        ["All 420,000 licensed drivers living in the county", "Target population"],
        ["True mean weekly commute time μ across all county drivers", "Population parameter"],
        ["600 drivers drawn via computer-generated random ID numbers", "Random sample"],
        ["Observed average of 4.8 commute hours x̄ among the 600 drivers", "Sample statistic"],
      ],
    },
    check: {
      prompt:
        "A factory supervisor tests only the first 50 batteries produced on Monday morning Shift 1 to estimate the weekly defect rate across all three daily shifts. What sampling flaw undermines this estimate?",
      choices: [
        "The supervisor used proportions instead of means to measure battery defects",
        "Testing 50 batteries destroys the independence of the remaining batteries",
        "Convenience sampling from one start-of-week shift misses shift-change and late-week wear patterns",
      ],
      correct: 2,
    },
    reteach:
      "Always separate two questions before trusting any survey number: 'Whom do we want to learn about?' (population) and 'How were the measured individuals chosen?' (sampling method). Remember the P-P and S-S anchor: Parameters describe Populations (fixed, usually unknown numbers), while Statistics summarize Samples (known numbers that vary slightly from one random sample to the next). Even a massive biased sample stays off target, whereas a well-drawn random sample centers squarely on the parameter.",
    transfer: {
      setting: "In an ecological fishery survey",
      prompt:
        "Biologists drop nets at 120 randomly generated GPS coordinates across a reservoir to estimate adult bass mass and record x̄ = 1.45 kg. What inference is supported?",
      choices: [
        "1.45 kg is an unbiased sample estimate of the reservoir's true mean bass mass μ, with sampling variation",
        "Every single adult bass in the reservoir weighs within 0.05 kg of 1.45 kg",
        "The true mean mass μ across the reservoir equals 1.45 kg with zero uncertainty",
      ],
      correct: 0,
    },
    show: {
      prompt:
        "A district wants to estimate the mean weekly paid-work hours of all 2,400 juniors across four high schools. Which sampling design supports valid population inference, and what parameter does it estimate?",
      choices: [
        "Interview 200 juniors leaving a weekend shopping mall; estimates the mall visitors' work hours",
        "Randomly select 150 juniors from the district roster stratified across all four schools; estimates the true district junior mean μ",
        "Email an optional link to all 2,400 juniors and average the first 300 replies; estimates μ without bias",
      ],
      correct: 1,
      rubric: {
        what: "distinguishing populations, parameters, random samples, and statistics while identifying sampling bias",
        notYet:
          "Confuses sample statistics with population parameters, or treats large convenience and voluntary-response polls as unbiased.",
        partly:
          "Identifies obvious voluntary-response bias accurately, yet blurs the distinction between the sampled group and the broader target population.",
        yes: "Distinguishes parameters from statistics cleanly, explains why random selection enables valid inference, and diagnoses convenience or self-selection bias.",
      },
    },
  },

  "ccss.math.hss.ic.a.2": {
    materials:
      "simulation dot-plot boards, tail-proportion checklists, fair-model spinners, and calculators",
    teach:
      "To decide whether an observed result is consistent with a proposed chance model, assume the model is true and simulate hundreds or thousands of repeated trials under that exact model. Plot the simulated outcomes to see what random variation normally produces, then measure the tail proportion of simulations at least as extreme as the observed result. If the observed outcome occurs frequently under the model (say, in 20% or 40% of simulations), the data are consistent with the model; if it falls in a rare tail (commonly under 5%), the data give convincing evidence against the model.",
    guided: {
      prompt:
        "A number cube rolled 60 times lands on 6 eighteen times (30%, compared with 16.7% expected). In 1,000 simulated sets of 60 fair rolls, 18 or more sixes occurred only 9 times (0.9%). Is the fair-cube model consistent with this result?",
      choices: [
        "Consistent, because 18 sixes occurred in 9 simulated trials, proving it is possible",
        "Inconsistent, because observing 18 or more sixes occurs in only 0.9% of fair-cube simulations",
        "Consistent, because 60 rolls can mathematically produce anywhere from 0 to 60 sixes",
      ],
      correct: 1,
      hint: "Look at how rarely 18 or more sixes happened when the cube was genuinely fair: 9 out of 1,000 is less than 1%.",
    },
    practice: {
      prompt:
        "A minted coin tossed 40 times shows 23 heads (57.5%). In 500 simulations of 40 fair tosses, 23 or more heads occurred in 214 trials (42.8%). What should you conclude about the fair-coin model?",
      choices: [
        "Reject the fair-coin model because 23 heads exceeds the expected 20 heads by 3 flips",
        "Conclude the coin's true probability of landing heads must equal exactly 0.575",
        "Consistent with a fair coin because 23 or more heads occurs 42.8% of the time by chance",
      ],
      correct: 2,
    },
    sort: {
      prompt:
        "Match each simulated tail proportion (how often a chance model produced a result at least as extreme as observed) to the appropriate conclusion.",
      pairs: [
        ["2 of 500 simulated trials (0.4%)", "Strong evidence against the proposed chance model"],
        ["190 of 500 simulated trials (38.0%)", "Consistent with ordinary random variation under the model"],
        ["8 of 500 simulated trials (1.6%)", "Rare under the model; warrants questioning the claim"],
        ["135 of 500 simulated trials (27.0%)", "Well within typical expectations of the model"],
      ],
    },
    check: {
      prompt:
        "A ceramic manufacturer claims at most 10% of tiles have hairline chips. A random batch of 50 tiles contains 11 chipped tiles (22%). In 1,000 simulations of 50 tiles at p = 0.10, 11 or more chipped tiles appeared 8 times (0.8%). What does this simulation show?",
      choices: [
        "The 10% claim is inconsistent with the batch; 11 chipped tiles is far too rare (0.8%) under p = 0.10",
        "The 10% claim is supported because 8 simulated runs matched or exceeded 11 chipped tiles",
        "The simulation proves the manufacturer's exact defect rate equals 0.8%",
      ],
      correct: 0,
    },
    reteach:
      "Simulation answers a 'what-if' question: 'If the claimed model really were true, how surprising would our actual data be?' Never judge surprise just by checking whether an observation equals the exact center—random processes naturally wobble around the center! Instead, compute the tail share: counts at or beyond the observed value divided by total simulated runs. Small tail shares (like under 5%) signal genuine surprise against the model; large tail shares (like 15% or 40%) mean random chance easily explains the gap.",
    transfer: {
      setting: "In a sensory taste-test lab",
      prompt:
        "Out of 25 blindfolded tasters choosing between a reformulated cold brew and the original, 16 pick the new recipe. Under 1,000 simulations of no true preference (p = 0.50), 16 or more picks occur in 115 trials (11.5%). At a 5% rarity threshold, does this refute the no-preference model?",
      choices: [
        "Yes, because 16 out of 25 is 64%, which is clearly higher than 50%",
        "No, because 11.5% exceeds 5%, so 16 picks is still reasonably consistent with random guessing",
        "Yes, because only 115 out of 1,000 trials exceeded 16, leaving 885 below it",
      ],
      correct: 1,
    },
    show: {
      prompt:
        "An analytics staff tests whether a player's 28 makes in 35 attempts (80%) fits their historical 60% shooting model. Across 2,000 simulations of 35 shots at p = 0.60, 28 or more makes occurred 14 times. Compute the tail proportion and evaluate the 60% model.",
      choices: [
        "Tail proportion 7.0%; consistent with the historical 60% shooting model",
        "Tail proportion 0.7%; proves the player's true shooting rate must equal 80%",
        "Tail proportion 0.7%; inconsistent with the 60% model, showing higher accuracy",
      ],
      correct: 2,
      rubric: {
        what: "evaluating whether an observed result is consistent with a data-generating chance model via simulation tail proportions",
        notYet:
          "Rejects a model whenever observed data differ at all from the expected value, or treats any nonzero tail count as confirming the model.",
        partly:
          "Computes the simulated tail proportion accurately, yet misinterprets whether a small or large tail percentage supports or challenges the model.",
        yes: "Calculates simulated tail probabilities cleanly and judges accurately whether observed evidence is consistent with or surprising under the chance model.",
      },
    },
  },

  "ccss.math.hss.ic.b.3": {
    materials:
      "study-design comparison charts, random-selection vs random-assignment cards, confounding-variable scenario mats, and inference matrices",
    teach:
      "Three major statistical study designs answer distinct questions. A sample survey randomly selects units from a population to estimate population characteristics without imposing any treatment. An observational study compares naturally occurring groups without random treatment assignment—it can reveal associations, yet lurking confounders block causal claims. A randomized experiment actively assigns treatments at random to experimental units, balancing confounders across groups so differences in outcomes support cause-and-effect conclusions. Random selection buys generalization to the population; random assignment buys causation.",
    guided: {
      prompt:
        "Sleep researchers recruit 90 adult volunteers with insomnia, randomly assign 45 to wear amber blue-light lenses and 45 to wear clear lenses for two weeks, and find shorter sleep latency in the amber group. What design is this, and what scope of conclusion is valid?",
      choices: [
        "Sample survey; generalizes sleep latency directly to every adult in the country",
        "Observational study; detects only an association with no causal evidence at all",
        "Randomized experiment; supports causation for similar volunteers, not all adults",
      ],
      correct: 2,
      hint: "Check both random steps separately: were subjects randomly assigned to treatments (causation), and were they randomly drawn from all adults (generalization)?",
    },
    practice: {
      prompt:
        "Public-health analysts compare medical charts of 2,000 residents who already commute by bicycle against 2,000 residents who drive, finding lower resting heart rates among cyclists. Why is this an observational study, and what conclusion is warranted?",
      choices: [
        "Researchers observed pre-existing commute habits without random assignment, so the data show association rather than proven causation",
        "Tracking 4,000 residents is large enough to cancel all confounding variables and prove cycling causes the entire drop",
        "Because medical charts were already archived, the study counts as a sample survey rather than an observational comparison",
      ],
      correct: 0,
    },
    sort: {
      prompt:
        "Match each investigation summary to its study design and strongest defensible conclusion.",
      pairs: [
        ["Randomly call 800 city households to estimate park-usage rates", "Sample survey: generalize estimate to city households"],
        ["Split 60 volunteers randomly into two sleep-hygiene routines", "Randomized experiment: supports a causal treatment claim"],
        ["Compare grades of students who voluntarily attend vs. skip tutoring", "Observational study: shows association only (confounding risk)"],
        ["Draw random schools from a state and randomly assign half to a new lab kit", "Randomized experiment with random sample: causal and generalizable"],
      ],
    },
    check: {
      prompt:
        "An instructor lets students choose whether to study with paper index cards or a flashcard app before an exam; app users average 6 points higher. What design flaw prevents claiming the app caused the 6-point gain?",
      choices: [
        "The exam scores are quantitative numbers rather than two categorical labels",
        "Self-selection confounds the result since motivated students may pick the app",
        "Each study group needs at least 1,000 students before comparing mean scores",
      ],
      correct: 1,
    },
    reteach:
      "Use a 2×2 mental checklist on every study: Question 1—'Were participants randomly selected from the target population?' Yes lets you generalize to that population. Question 2—'Did researchers randomly assign participants to treatments?' Yes lets you infer cause and effect. If neither happened, stay cautious; if only random selection happened (survey/observational), report population associations without causal verbs; if only random assignment happened (volunteer experiment), claim causation within the volunteer profile.",
    transfer: {
      setting: "In an agronomy field station",
      prompt:
        "Agronomists have 40 test plots and want causal evidence on whether drip irrigation boosts tomato yield over overhead sprinklers. Which protocol supports a valid causal claim?",
      choices: [
        "Ask local farmers who already use drip irrigation or sprinklers to mail in last year's yield totals",
        "Assign drip irrigation to the 20 sunniest southern plots and sprinklers to the 20 northern plots",
        "Use a randomizer to assign 20 plots to drip irrigation and 20 to sprinklers while keeping soil and fertilizer uniform",
      ],
      correct: 2,
    },
    show: {
      prompt:
        "A health magazine reports on a random sample of 1,500 U.S. high-school students surveyed about habits: daily breakfast eaters averaged a 0.35 higher GPA than non-eaters. Evaluate what this study design can and cannot validly claim.",
      choices: [
        "Generalizes a breakfast-GPA association to U.S. teens, yet cannot prove causation without random assignment",
        "Proves eating breakfast causes a 0.35 GPA gain for all U.S. teens because the sample was drawn randomly",
        "Cannot generalize to U.S. teens because the researchers did not assign breakfast menus randomly",
      ],
      correct: 0,
      rubric: {
        what: "distinguishing sample surveys, observational studies, and randomized experiments and matching each design to its valid scope of inference",
        notYet:
          "Claims causation from observational comparisons or assumes random selection automatically eliminates treatment confounding.",
        partly:
          "Names surveys, observational studies, and experiments accurately, yet conflates random sampling (generalization) with random assignment (causation).",
        yes: "Separates random selection from random assignment accurately and aligns every study design to the exact claims it can defend.",
      },
    },
  },

  "ccss.math.hss.ic.b.4.simulation": {
    materials:
      "simulated sampling-distribution dot plots, margin-of-error interval strips, sample-size scaling cards, and calculators",
    teach:
      "Because every random sample differs slightly from the population, a single sample statistic (p̂ or x̄) should be paired with a margin of error (ME). By simulating hundreds of random samples of the same size n from a model centered at the estimate, we observe a bell-shaped sampling distribution whose spread is measured by its simulated standard deviation (SD_sim). Roughly 95% of simulated sample statistics fall within 2 standard deviations of the center, giving ME ≈ 2 × SD_sim and a plausible interval [estimate − ME, estimate + ME]. Increasing sample size n reduces sampling variation and narrows the margin of error.",
    guided: {
      prompt:
        "A random survey of 400 residents finds p̂ = 0.54 favor expanding bike lanes. Simulating 1,000 random samples of size 400 at p = 0.54 produces a sampling distribution with SD = 0.025. What are the approximate margin of error and 95% plausible interval?",
      choices: [
        "ME = ±0.05; plausible interval from 0.49 to 0.59",
        "ME = ±0.025; plausible interval from 0.515 to 0.565",
        "ME = ±0.10; plausible interval from 0.44 to 0.64",
      ],
      correct: 0,
      hint: "Multiply the simulated standard deviation 0.025 by 2 to form the 95% margin of error, then add and subtract it from 0.54.",
    },
    practice: {
      prompt:
        "A random sample of 64 lithium battery packs yields a mean runtime of x̄ = 11.4 hours, and repeated simulated sampling gives SD_sim = 0.35 hours. What is the resulting plausible interval for the true population mean runtime?",
      choices: [
        "11.05 hours to 11.75 hours",
        "10.70 hours to 12.10 hours",
        "10.00 hours to 12.80 hours",
      ],
      correct: 1,
    },
    sort: {
      prompt:
        "Using ME ≈ 2 × SD_sim, match each sample estimate and simulated standard deviation to its exact 95% plausible interval.",
      pairs: [
        ["p̂ = 0.62, SD_sim = 0.03", "0.56 to 0.68"],
        ["p̂ = 0.38, SD_sim = 0.02", "0.34 to 0.42"],
        ["x̄ = 82.0, SD_sim = 1.5", "79.0 to 85.0"],
        ["x̄ = 45.5, SD_sim = 2.25", "41.0 to 50.0"],
      ],
    },
    check: {
      prompt:
        "A random civic poll estimates 52% voter approval with a simulated margin of error of ±4 percentage points (plausible interval 48% to 56%). Can analysts conclude with high confidence that a strict majority (above 50%) approves?",
      choices: [
        "Yes, because the sample point estimate of 52% stands clearly above 50%",
        "Yes, because the upper boundary of the plausible interval reaches 56%",
        "No, because values at or below 50% (48% to 50%) remain inside the interval",
      ],
      correct: 2,
    },
    reteach:
      "Picture the simulated sampling distribution as a dartboard centered on your sample estimate: roughly 95% of random samples land within two standard deviations on either side. Step 1: double the simulated standard deviation (ME = 2 × SD_sim). Step 2: subtract ME for the lower bound and add ME for the upper bound. Remember also how sample size n controls precision: quadrupling n cuts SD_sim and ME roughly in half because sampling spread scales inversely with √n.",
    transfer: {
      setting: "In an air-quality monitoring team",
      prompt:
        "Monitoring 100 random days yields mean PM2.5 = 14.8 µg/m³ with simulated SD = 0.6 µg/m³ (ME = ±1.2 µg/m³). If the team quadruples its random sample to 400 days, how will the simulated margin of error change?",
      choices: [
        "It shrinks to roughly half, from ±1.2 µg/m³ to about ±0.6 µg/m³",
        "It shrinks to one-fourth, from ±1.2 µg/m³ to ±0.3 µg/m³",
        "It stays at ±1.2 µg/m³ because population air quality has not changed",
      ],
      correct: 0,
    },
    show: {
      prompt:
        "A random sample of 250 commuters shows p̂ = 0.44 hold rail passes, and 500 simulated samples of size 250 give SD_sim = 0.031. Compute the approximate margin of error and decide whether an agency target of 52% lies within the plausible interval.",
      choices: [
        "ME = ±0.031; interval 0.409 to 0.471, so 0.52 is plausible",
        "ME = ±0.062; interval 0.378 to 0.502, so 0.52 lies above the plausible range",
        "ME = ±0.093; interval 0.347 to 0.533, so 0.52 lies inside the plausible range",
      ],
      correct: 1,
      rubric: {
        what: "developing a margin of error from a simulated sampling distribution and interpreting plausible intervals for population parameters",
        notYet:
          "Uses 1 × SD instead of 2 × SD for a 95% margin of error, adds ME in only one direction, or treats the point estimate as exact.",
        partly:
          "Computes estimate ± 2 × SD_sim accurately, yet misinterprets whether a benchmark value inside or outside the interval is plausible.",
        yes: "Builds accurate simulated margins of error, constructs plausible intervals cleanly, explains sample-size scaling, and evaluates claims against the interval.",
      },
    },
  },

  "ccss.math.hss.ic.b.5": {
    materials:
      "rerandomization shuffle decks, treatment-difference dot-plot mats, tail-cutoff markers, and calculators",
    teach:
      "In a randomized experiment comparing Treatment A and Treatment B, compute the observed difference in group means (x̄_A − x̄_B) or proportions (p̂_A − p̂_B). Could random assignment alone produce a gap that large even if the two treatments acted identically? To test this, pool all observed responses, randomly re-deal them into two groups of the same sizes hundreds of times, and plot every simulated difference. This randomization distribution centers near 0; if the observed difference sits in a rare tail (commonly under 5% of shuffles), we have statistically significant evidence of a genuine treatment effect.",
    guided: {
      prompt:
        "Twenty-four seedlings are randomly split between Compost A (mean height 18.6 cm) and Compost B (mean height 15.1 cm), giving an observed difference of +3.5 cm. Across 500 rerandomizations, differences of +3.5 cm or greater occur only 6 times (1.2%). What does this imply?",
      choices: [
        "Random assignment alone frequently creates a 3.5 cm gap, so the composts performed identically",
        "There is statistically significant evidence that Compost A caused greater growth than Compost B",
        "Compost A guarantees every single seedling will grow exactly 3.5 cm taller than Compost B",
      ],
      correct: 1,
      hint: "Only 6 out of 500 random re-splits (1.2%) reached +3.5 cm—far below a typical 5% threshold.",
    },
    practice: {
      prompt:
        "Thirty volunteers are randomly assigned to solve logic puzzles either with soft instrumental music or in silence; the music group averages +1.4 points higher. In 400 rerandomizations, gaps of at least +1.4 points appear in 118 trials (29.5%). Judge statistical significance.",
      choices: [
        "Statistically significant, because the observed difference is positive (+1.4 points)",
        "Statistically significant, because 118 out of 400 is less than half of the simulated shuffles",
        "Not statistically significant, because random assignment alone produces gaps of +1.4 or larger 29.5% of the time",
      ],
      correct: 2,
    },
    sort: {
      prompt:
        "Match each stage of a rerandomization significance test to its statistical purpose.",
      pairs: [
        ["Calculate observed x̄_A − x̄_B from the actual experiment", "Quantify the treatment gap found in the data"],
        ["Pool all response cards and deal randomly into groups A and B", "Model chance variation assuming no real treatment difference"],
        ["Repeat the random re-split 500 times and graph every difference", "Construct the randomization distribution centered near 0"],
        ["Find the fraction of simulated gaps at least as extreme as observed", "Estimate how plausible random assignment alone is as an explanation"],
      ],
    },
    check: {
      prompt:
        "A 200-trial rerandomization distribution for two exterior paints produces simulated durability differences ranging from −4.2 to +4.5 units, with 96% falling between −3.0 and +3.0. The actual randomized experiment measured a difference of +4.8 units. What conclusion is warranted?",
      choices: [
        "Convincing evidence of a real paint durability difference, because 0% of rerandomizations reached +4.8",
        "No evidence of a difference, because +4.8 is only 0.3 units above the simulated maximum +4.5",
        "Inconclusive evidence, because some simulated differences were negative while +4.8 is positive",
      ],
      correct: 0,
    },
    reteach:
      "Think of rerandomization as testing the 'no-difference hypothesis': if both treatments truly had the exact same effect on every participant, each participant would get the exact same score regardless of which group label they received. Shuffling the labels shows what random luck alone creates. When your real difference lands far out in the tail (a small percentage like 1% or 2%), luck is an implausible explanation and the treatment wins; when it lands inside the crowded middle (like 25% or 40%), luck remains a solid explanation.",
    transfer: {
      setting: "In a digital product A/B test",
      prompt:
        "Website visitors are randomly routed to Checkout Layout A or Layout B; Layout B beats Layout A by +7.2 percentage points in completed orders. Across 1,000 rerandomizations, gaps of +7.2 points or more occur in 14 shuffles (1.4%). What decision is statistically justified?",
      choices: [
        "Keep Layout A because 14 shuffles still produced gaps as large as +7.2 points",
        "Adopt Layout B because a 1.4% tail rate provides statistically significant evidence of a real gain",
        "Run an observational survey instead because random routing cannot test causation",
      ],
      correct: 1,
    },
    show: {
      prompt:
        "Engineers randomly assign 20 identical battery cells to Charging Profile 1 or Profile 2; after 300 cycles, Profile 1 retains +4.6 percentage points more capacity on average. In 500 rerandomizations, simulated differences of +4.6 points or higher appear 9 times. Compute the simulated tail proportion and judge significance.",
      choices: [
        "Tail proportion 18.0%; not statistically significant evidence of a charging difference",
        "Tail proportion 4.6%; proves Profile 1 increases battery life on every cell by 4.6%",
        "Tail proportion 1.8% (9/500); statistically significant evidence that Profile 1 improves retained capacity",
      ],
      correct: 2,
      rubric: {
        what: "comparing two treatments in a randomized experiment and evaluating statistical significance via rerandomization simulation",
        notYet:
          "Treats any nonzero difference in group means as statistically significant or miscomputes the simulated tail proportion.",
        partly:
          "Computes the randomization tail proportion accurately, yet overclaims deterministic effects or confuses lack of significance with proof of zero effect.",
        yes: "Uses randomization distributions cleanly to measure tail rarity and distinguishes statistically significant treatment effects from chance variation.",
      },
    },
  },

  "ccss.math.hss.ic.b.6": {
    materials:
      "media-report critique rubrics, graph-distortion inspection cards, absolute-vs-relative risk sheets, and data-audit checklists",
    teach:
      "Evaluating a data-based report requires tracing bold headlines back to four concrete checkpoints: (1) Sampling quality—who was measured and whether non-random bias distorted the group; (2) Study design—whether causal claims like 'prevents' or 'causes' actually came from a randomized experiment rather than an observational correlation; (3) Uncertainty—whether sample size and margin of error allow the headline's distinction; and (4) Honest presentation—checking for truncated vertical axes or relative percentage leaps built on tiny baseline counts.",
    guided: {
      prompt:
        "A wellness site headlines 'Focus Drink Z boosts alertness by 100%!' after surveying 12 paid brand ambassadors who tried the drink with no comparison group. Which critique identifies the core statistical weakness?",
      choices: [
        "The report listed percentages instead of decimal proportions in the headline",
        "Alertness should be evaluated with a histogram rather than a survey score",
        "Twelve paid volunteers with no randomized control group cannot prove causation",
      ],
      correct: 2,
      hint: "Audit both who was included (12 paid ambassadors) and what design element is missing (a randomized control group).",
    },
    practice: {
      prompt:
        "A local newspaper prints 'Candidate A surges ahead of Candidate B, 51% to 49%' from a random poll of 600 voters carrying a ±4 percentage-point margin of error. How should an informed reader evaluate this headline?",
      choices: [
        "Unsupported: a 2-point lead lies well inside ±4%, making the contest a statistical tie",
        "Accurate: 51% is strictly above 50% and leads Candidate B in a random voter sample",
        "Invalid: polling only 600 voters covers under 1% of the city and creates bias",
      ],
      correct: 0,
    },
    sort: {
      prompt:
        "Match each questionable media claim to the specific statistical flaw it commits.",
      pairs: [
        ["'Green tea prevents memory loss,' based on a dietary questionnaire", "Causal verb drawn from an observational survey"],
        ["'Rare defect jumps 200%!' after cases rose from 1 to 3 out of 10,000", "Relative percentage exaggerates a tiny baseline count"],
        ["'81% of radio call-in listeners reject transit funding'", "Voluntary-response selection bias"],
        ["Bar chart y-axis runs from 95% to 98% to make a 1% gap look triple in height", "Truncated vertical axis distorts visual magnitude"],
      ],
    },
    check: {
      prompt:
        "A press release announces that a daily supplement 'cuts risk of condition X by 50%,' noting that incidence fell from 2 per 1,000 people to 1 per 1,000 in a randomized trial. What key numerical perspective should a critical reader add?",
      choices: [
        "A 50% reduction means half of everyone taking the supplement avoided condition X entirely",
        "The absolute drop is only 0.1 percentage points (1 per 1,000), so sample size matters too",
        "Because incidence fell by 1 per 1,000, the relative risk drop should be reported as 1%",
      ],
      correct: 1,
    },
    reteach:
      "Read every statistical headline like a forensic auditor with four questions: Who was counted? Was a treatment randomly assigned? How wide is the margin of error? And what are the raw numbers behind every percentage? Checking raw baselines instantly deflates sensational relative percentages (moving from 2 to 1 per 1,000 is 50% relative yet 0.1% absolute), and inspecting axis zero-points exposes visual exaggerations.",
    transfer: {
      setting: "In a city-council budget hearing",
      prompt:
        "A lighting vendor claims new LED streetlamps caused a 15% drop in winter night collisions citywide compared with the prior year, even though total snowfall fell by half that winter. What statistical issue undermines the vendor's causal claim?",
      choices: [
        "Percentage drops smaller than 20% cannot support municipal policy decisions",
        "Citywide collision counts must be converted into box plots before any comparison",
        "Milder winter weather confounds the drop without a controlled comparison group",
      ],
      correct: 2,
    },
    show: {
      prompt:
        "A consumer lab tests 400 randomly bought smartphones and reports mean battery life of 14.4 hr (±0.5 hr) for Brand P and 14.0 hr (±0.5 hr) for Brand Q. Which statement evaluates the report's evidence faithfully?",
      choices: [
        "The intervals (13.9–14.9 vs. 13.5–14.5 hr) overlap heavily, showing no reliable Brand P lead",
        "Brand P clearly leads Brand Q because 14.4 hr exceeds 14.0 hr across 400 tested phones",
        "Both brands must average exactly 14.2 hr because their margins of error are identical",
      ],
      correct: 0,
      rubric: {
        what: "critically evaluating data-based reports by auditing sampling, study design, uncertainty intervals, and numerical framing",
        notYet:
          "Accepts sensational headlines or relative percentages at face value without checking margin of error, baseline counts, or study design.",
        partly:
          "Spots blatant bias such as call-in polls, yet overlooks subtler errors like overlapping margins of error, confounding, or relative-vs-absolute risk.",
        yes: "Traces reported claims back to sampling methods, causal validity, margins of error, and absolute numerical evidence with precision.",
      },
    },
  },

  // =========================================================================
  // INTERPRETING CATEGORICAL & QUANTITATIVE DATA (HSS.ID — first 2 of 10)
  // =========================================================================

  "ccss.math.hss.id.a.1": {
    materials:
      "dot-plot number lines, histogram bin templates, five-number summary strips, and box-plot rulers",
    teach:
      "Quantitative distributions can be displayed with dot plots, histograms, or box plots, and each display highlights different structural details. Dot plots show every single data value, making them ideal for small datasets when exact values, clusters, and gaps matter. Histograms group larger or continuous datasets into equal-width intervals (bins) to reveal overall shape—skewness, symmetry, and peaks—while hiding individual observations. Box plots summarize the five-number summary (Min, Q1, Median, Q3, Max) and IQR cleanly for side-by-side group comparisons, though they conceal individual dots and internal double peaks.",
    guided: {
      prompt:
        "Nine ordered daily high temperatures (°C) are 12, 14, 15, 17, 19, 20, 22, 24, 28. Identify the exact five-number summary (Min, Q1, Median, Q3, Max) needed to construct a box plot.",
      choices: [
        "Min = 12, Q1 = 14.5, Median = 19, Q3 = 23, Max = 28",
        "Min = 12, Q1 = 15, Median = 19, Q3 = 22, Max = 28",
        "Min = 12, Q1 = 14.5, Median = 18.5, Q3 = 23, Max = 28",
      ],
      correct: 0,
      hint: "The 5th value (19) is the median; Q1 is the median of the lower four values {12, 14, 15, 17}, and Q3 is the median of the upper four values {20, 22, 24, 28}.",
    },
    practice: {
      prompt:
        "A regional planner wants to compare commute times for 1,200 workers across four highway corridors on a single compact visual, highlighting each corridor's median and middle-50% spread. Which display is most effective?",
      choices: [
        "Four separate dot plots displaying all 1,200 individual dots",
        "Side-by-side box plots aligned to a shared time axis",
        "A single pie chart dividing the 1,200 workers into four corridor slices",
      ],
      correct: 1,
    },
    sort: {
      prompt:
        "Match each quantitative graphing goal to the statistical display or summary that best preserves the needed feature.",
      pairs: [
        ["Keep every exact measurement visible for 16 chemistry trials", "Dot plot"],
        ["Expose whether 400 exam scores are bimodal or right-skewed", "Histogram"],
        ["Compare medians and IQRs of five lab sections on one scale", "Side-by-side box plots"],
        ["Mark exact quartile cutoffs (Min, Q1, Med, Q3, Max) directly", "Five-number summary"],
      ],
    },
    check: {
      prompt:
        "A histogram of marathon finish distances in a training log shows bin [20, 30) km with frequency 14 and bin [30, 40) km with frequency 9. What can be read directly from these two bins?",
      choices: [
        "The exact median across these 23 runs is guaranteed to be 25 km",
        "All 14 runs in the first bin equal the bin midpoint of 25 km",
        "14 runs fall in [20, 30) and 9 in [30, 40), without exact values",
      ],
      correct: 2,
    },
    reteach:
      "Before graphing, sort the values from least to greatest and ask what feature you cannot afford to lose. For box plots with an odd count n, exclude the single middle median when splitting into equal lower and upper halves to find Q1 and Q3; for an even count n, split cleanly into two equal halves of size n/2. Remember what each graph sacrifices: histograms trade away exact values to show shape cleanly, while box plots trade away internal clusters to compare centers and spreads rapidly.",
    transfer: {
      setting: "In a hydrology field report",
      prompt:
        "Eleven ordered storm rainfall totals (mm) are 4, 6, 7, 8, 10, 12, 14, 15, 18, 21, 26. What are Q1, Median, and Q3 for this distribution?",
      choices: [
        "Q1 = 7 mm, Median = 12 mm, Q3 = 18 mm",
        "Q1 = 7.5 mm, Median = 12 mm, Q3 = 19.5 mm",
        "Q1 = 8 mm, Median = 14 mm, Q3 = 21 mm",
      ],
      correct: 0,
    },
    show: {
      prompt:
        "Forty physics lab scores split sharply into two clusters—20 scores near 65 and 20 scores near 92—with almost no scores in the middle. Why would showing only a box plot mislead a reader compared with a histogram?",
      choices: [
        "A box plot cannot display scores above 90 without distorting the horizontal scale",
        "A box plot hides the two clusters and central gap, whereas a histogram exposes them",
        "A box plot always displays the mean instead of the median whenever scores cluster",
      ],
      correct: 1,
      rubric: {
        what: "representing quantitative distributions with dot plots, histograms, and box plots while recognizing what each display reveals or conceals",
        notYet:
          "Miscomputes quartiles on ordered lists, reads bin frequencies as individual data values, or chooses displays mismatched to dataset size and purpose.",
        partly:
          "Finds medians and reads histograms accurately, yet slips on Q1/Q3 halving rules or misses why box plots hide bimodality.",
        yes: "Constructs accurate five-number summaries and selects or interprets dot plots, histograms, and box plots with full awareness of their strengths and limits.",
      },
    },
  },

  "ccss.math.hss.id.a.3": {
    materials:
      "skew-and-outlier balance beams, 1.5×IQR fence templates, paired distribution cards, and calculators",
    teach:
      "Interpreting a distribution in context means linking its shape, center, spread, and outliers to the real process that produced it. When a distribution is roughly symmetric with no extreme outliers, the mean and standard deviation summarize center and spread cleanly. When data are strongly skewed or contain extreme outliers, the mean and standard deviation get pulled toward the long tail, so the resistant median and interquartile range (IQR = Q3 − Q1) describe typical values far better. Formally, an observation is flagged as an outlier if it lies below Q1 − 1.5(IQR) or above Q3 + 1.5(IQR).",
    guided: {
      prompt:
        "Seven salaries at a small software studio (in thousands of dollars) are 48, 50, 52, 54, 56, 58, and 242 (mean = $80k, median = $54k). Which measure of center better describes a typical employee's pay and why?",
      choices: [
        "The mean of $80k, because it incorporates every single salary in the studio",
        "The median of $54k, because the $242k outlier pulls the mean above six workers",
        "Either measure works equally well since both sit between $48k and $242k",
      ],
      correct: 1,
      hint: "Compare how many employees actually earn near $80k versus near $54k when one extreme salary sits far above the rest.",
    },
    practice: {
      prompt:
        "Battery cycle-life tests on a laptop model yield Q1 = 420, Median = 460, and Q3 = 500 cycles. Apply the 1.5 × IQR rule to compute the upper outlier fence and classify a unit lasting 635 cycles.",
      choices: [
        "Upper fence = 580 cycles; 635 cycles is inside the normal range",
        "Upper fence = 660 cycles; 635 cycles is not an outlier",
        "Upper fence = 620 cycles; 635 cycles exceeds 620 and is flagged as an upper outlier",
      ],
      correct: 2,
    },
    sort: {
      prompt:
        "Match each distribution pattern or modification to its exact effect on center and spread measures.",
      pairs: [
        ["Strongly right-skewed regional housing prices", "Mean is pulled noticeably higher than the median"],
        ["Removing one extreme high outlier from a dataset", "Mean and standard deviation drop sharply while median and IQR barely move"],
        ["Two symmetric classes with equal means, Class B has larger SD", "Class B scores scatter more widely around the shared center"],
        ["Strongly left-skewed quiz scores with a few very low zeros", "Mean is pulled noticeably lower than the median"],
      ],
    },
    check: {
      prompt:
        "Two commuter rail lines share the exact same median wait time of 9 minutes. Line A is symmetric with IQR = 2 minutes and no outliers, while Line B is right-skewed with IQR = 7 minutes and delays reaching 28 minutes. What contextual conclusion follows?",
      choices: [
        "Line A delivers much more predictable waits, whereas Line B has wider variability and occasional severe delays",
        "Both rail lines offer identical commuter reliability because their median waits are both 9 minutes",
        "Line B is more consistent because a wider IQR spreads passengers evenly across trains",
      ],
      correct: 0,
    },
    reteach:
      "Remember the phrase 'mean chases the tail.' Wherever a long skew tail or extreme outlier stretches—right or left—the mean gets dragged in that direction while the median stays anchored near the bulk of the data. For the outlier fence test, follow three quick steps: (1) find IQR = Q3 − Q1, (2) multiply IQR by 1.5, and (3) subtract that buffer from Q1 for the lower fence and add it to Q3 for the upper fence. Anything strictly beyond either fence is an outlier.",
    transfer: {
      setting: "In an aerospace precision audit",
      prompt:
        "Two CNC lathes cut titanium bolts whose symmetric diameter distributions both center at mean 10.00 mm with no outliers: Lathe 1 has SD = 0.04 mm and Lathe 2 has SD = 0.22 mm. Which lathe is better suited for tight-tolerance bolts and why?",
      choices: [
        "Lathe 2, because a larger standard deviation covers a wider variety of bolt sizes",
        "Lathe 1, because it holds the exact same 10.00 mm target center with less than one-fifth the spread",
        "Neither lathe has an advantage because both distributions share the exact same mean",
      ],
      correct: 1,
    },
    show: {
      prompt:
        "Nine weekly lab-supply costs ($) are 110, 114, 118, 120, 122, 126, 130, 134, 290 (Q1 = 116, Median = 122, Q3 = 132). Apply the 1.5 × IQR rule to evaluate $290 and choose the best pair of summary statistics.",
      choices: [
        "Upper fence = $148; $290 is an outlier, so report mean and standard deviation",
        "Upper fence = $316; $290 is not an outlier, so report mean and standard deviation",
        "Upper fence = $156; $290 is an outlier, so report median ($122) and IQR ($16)",
      ],
      correct: 2,
      rubric: {
        what: "interpreting differences in shape, center, and spread in context and applying the 1.5 × IQR rule to assess outliers",
        notYet:
          "Uses mean and standard deviation uncritically on heavily skewed datasets or miscalculates IQR fences by omitting the 1.5 factor.",
        partly:
          "Computes IQR and fences accurately, yet misses connecting spread and skewness differences to contextual reliability or typicality.",
        yes: "Applies the 1.5 × IQR rule cleanly, pairs resistant vs. non-resistant measures to distribution shape, and interprets center/spread gaps in context.",
      },
    },
  },

  "ccss.math.hss.id.a.4": {
    materials:
      "normal-curve Empirical Rule overlays, z-score conversion strips, bell-shape screening cards, and scientific calculators",
    teach:
      "A normal distribution N(μ, σ) models continuous data only when a histogram or dot plot confirms a roughly unimodal, symmetric bell shape—never when data are strongly skewed or bimodal. To compare values across different normal scales, compute the standardized z-score z = (x − μ) / σ, which counts how many standard deviations x sits above or below the mean. Under the Empirical Rule, roughly 68% of observations lie within ±1σ of μ, 95% within ±2σ, and 99.7% within ±3σ. Using symmetry around μ lets us read tail and asymmetric interval shares directly—for example, about 16% lie above μ + 1σ and 2.5% lie above μ + 2σ.",
    guided: {
      prompt:
        "Adult golden-retriever weights follow an approximately normal model with μ = 68 lb and σ = 6 lb. Use the Empirical Rule to estimate the percentage of dogs weighing between 62 lb and 80 lb.",
      choices: [
        "About 68%, covering one standard deviation on each side",
        "About 95%, covering two standard deviations on each side",
        "About 81.5%, combining 34% below the mean (−1σ) with 47.5% above the mean (+2σ)",
      ],
      correct: 2,
      hint: "Convert both endpoints to z-scores: 62 lb is z = −1 (34% to the mean) and 80 lb is z = +2 (47.5% from the mean), then add the two regions.",
    },
    practice: {
      prompt:
        "Scores on a university placement exam follow a normal model N(μ = 500, σ = 40). Compute and interpret the z-score for a student who earns 560.",
      choices: [
        "z = +1.5, meaning the score sits 1.5 standard deviations above the mean",
        "z = +1.25, meaning the score sits 1.25 standard deviations above the mean",
        "z = +60, meaning the score sits 60 standard deviations above the mean",
      ],
      correct: 0,
    },
    sort: {
      prompt:
        "For a normal distribution with mean μ = 100 and standard deviation σ = 15, match each interval to its Empirical Rule estimated percentage.",
      pairs: [
        ["Values between 85 and 115", "About 68%"],
        ["Values above 130", "About 2.5%"],
        ["Values below 85", "About 16%"],
        ["Values between 70 and 130", "About 95%"],
      ],
    },
    check: {
      prompt:
        "Before fitting a normal curve, an analyst inspects histograms of three datasets: (I) symmetrical heights of 500 mature wheat stalks, (II) heavily right-skewed household net worth, and (III) bimodal waiting times at two distinct ferry docks. For which dataset(s) is a normal model appropriate?",
      choices: [
        "All three datasets, because every dataset has a computable mean and standard deviation",
        "Dataset I only, because Datasets II and III violate unimodal symmetry",
        "Datasets I and III, because only skewness disqualifies a normal model",
      ],
      correct: 1,
    },
    reteach:
      "Sketch a quick bell curve and label seven tick marks: μ − 3σ, μ − 2σ, μ − σ, μ, μ + σ, μ + 2σ, μ + 3σ. Memorize the symmetric half-band areas from the center outward: 34% for one step, 13.5% for the second step (34 + 13.5 = 47.5%), 2.35% for the third step, and 0.15% beyond ±3σ. Adding adjacent slice percentages turns any Empirical Rule question into straightforward addition—and checking the data histogram first ensures you never force a bell curve onto skewed or bimodal data.",
    transfer: {
      setting: "In a beverage bottling plant",
      prompt:
        "Sparkling-water fill volumes follow a normal model N(500 mL, 4 mL), and quality inspectors reject any bottle containing less than 492 mL. Out of 2,000 filled bottles, approximately how many are expected to be rejected?",
      choices: [
        "About 320 bottles (16% of 2,000)",
        "About 100 bottles (5% of 2,000)",
        "About 50 bottles (2.5% of 2,000)",
      ],
      correct: 2,
    },
    show: {
      prompt:
        "Final exams in two courses are modeled normally: Physics follows N(76, 8) and Chemistry follows N(82, 5). Elena scores 88 in Physics and 87 in Chemistry. Use z-scores to determine in which course she achieved the stronger relative standing.",
      choices: [
        "Physics, because z = (88 − 76)/8 = +1.5 exceeds her Chemistry z-score of (87 − 82)/5 = +1.0",
        "Chemistry, because its course mean of 82 is higher than the Physics mean of 76",
        "Both courses show equal standing because both raw scores sit just above 85",
      ],
      correct: 0,
      rubric: {
        what: "assessing normal-model appropriateness, computing z-scores, and estimating population percentages using the Empirical Rule",
        notYet:
          "Applies the normal curve to heavily skewed data, confuses 5% two-tailed area with 2.5% one-tailed area, or divides raw differences by μ instead of σ.",
        partly:
          "Computes z-scores accurately and recalls 68–95–99.7%, yet slips when splitting asymmetric intervals or comparing two normal scales.",
        yes: "Checks bell-shaped appropriateness first, calculates z-scores accurately, and estimates both symmetric and one-sided normal percentages cleanly.",
      },
    },
  },

  "ccss.math.hss.id.b.5": {
    materials:
      "categorical two-way frequency mats, joint/marginal/conditional denominator cards, color-coded fraction overlays, and calculators",
    teach:
      "A two-way frequency table summarizes two categorical variables and produces three distinct kinds of relative frequencies depending on the denominator. Marginal relative frequencies divide a row total or column total by the grand total to show the overall distribution of one variable. Joint relative frequencies divide an interior cell by the grand total to show the share matching both categories simultaneously. Conditional relative frequencies divide an interior cell by its row total (or column total) to compare rates across subgroups and uncover associations. Always verify which denominator matches the question before converting to percentages.",
    guided: {
      prompt:
        "A table of 200 juniors tracks commute mode and punctuality: Bus riders total 120 (18 late, 102 on time) and Walk/Bike commuters total 80 (12 late, 68 on time). Compute both the joint relative frequency of 'Bus and late' and the conditional relative frequency of 'late given Bus.'",
      choices: [
        "Joint = 18/200 = 9%; Conditional (late | Bus) = 18/120 = 15%",
        "Joint = 18/120 = 15%; Conditional (late | Bus) = 18/200 = 9%",
        "Joint = 30/200 = 15%; Conditional (late | Bus) = 18/30 = 60%",
      ],
      correct: 0,
      hint: "Joint relative frequencies always use the grand total (200) in the denominator, whereas conditional relative frequencies use the specified subgroup total (120).",
    },
    practice: {
      prompt:
        "A library log of 500 checkouts records Fiction (300 total: 210 digital, 90 print) and Nonfiction (200 total: 80 digital, 120 print). What is the marginal relative frequency of digital checkouts?",
      choices: [
        "42% (from 210 / 500)",
        "58% (from 290 / 500)",
        "70% (from 210 / 300)",
      ],
      correct: 1,
    },
    sort: {
      prompt:
        "In a 250-student arts table (Band: 100 total, 40 also in Drama; Non-Band: 150 total, 30 in Drama; Drama total = 70), match each ratio to its exact relative-frequency type.",
      pairs: [
        ["40 / 250 = 16%", "Joint relative frequency (Band and Drama)"],
        ["70 / 250 = 28%", "Marginal relative frequency (Drama overall)"],
        ["40 / 100 = 40%", "Conditional relative frequency (Drama given Band)"],
        ["30 / 150 = 20%", "Conditional relative frequency (Drama given Non-Band)"],
      ],
    },
    check: {
      prompt:
        "A partially completed table of 300 transit riders shows Train total = 180 (126 monthly pass, 54 single-ride) and Bus total = 120 (unknown monthly pass, 72 single-ride), with 174 monthly passes overall. Find the missing Bus monthly-pass count and the conditional percent of Bus riders holding a monthly pass.",
      choices: [
        "48 riders, representing 16% of Bus riders",
        "54 riders, representing 45% of Bus riders",
        "48 riders, representing 40% of Bus riders",
      ],
      correct: 2,
    },
    reteach:
      "Name the denominator out loud before dividing: 'Margin' means outer edge divided by grand total; 'Joint' means inside cell divided by grand total; 'Conditional' means inside cell divided by its own row total or column total. When filling missing entries in a table, work across rows and columns like a Sudoku grid—every row sums to its row total, every column sums to its column total, and both outer edges sum to the grand total.",
    transfer: {
      setting: "In a community immunization clinic",
      prompt:
        "Records for 400 older adults show 280 received Vaccine A (14 caught influenza) and 120 received Vaccine B (18 caught influenza). Compare conditional influenza rates to describe the categorical association.",
      choices: [
        "5% under Vaccine A versus 15% under Vaccine B, indicating a clear association favoring Vaccine A",
        "3.5% under Vaccine A versus 4.5% under Vaccine B, showing practically no difference",
        "14 cases versus 18 cases, proving both vaccines had almost identical protection rates",
      ],
      correct: 0,
    },
    show: {
      prompt:
        "A 160-member engineering club lists Grades 9–10 (100 total: 65 software, 35 hardware) and Grades 11–12 (60 total: 27 software, 33 hardware). Compute the marginal software share and both grade-level conditional software rates.",
      choices: [
        "Marginal = 40.6%; Conditional = 65% (Grades 9–10) vs. 16.9% (Grades 11–12), showing a large gap",
        "Marginal = 57.5%; Conditional = 65% (Grades 9–10) vs. 45% (Grades 11–12), showing an association",
        "Marginal = 55.0%; Conditional = 65% (Grades 9–10) vs. 45% (Grades 11–12), showing no association",
      ],
      correct: 1,
      rubric: {
        what: "summarizing and interpreting joint, marginal, and conditional relative frequencies in categorical two-way tables",
        notYet:
          "Confuses marginal, joint, and conditional denominators or compares raw cell totals directly across groups of different sizes.",
        partly:
          "Completes missing table counts and calculates marginal percentages accurately, yet switches joint and conditional denominators on multi-step prompts.",
        yes: "Distinguishes marginal, joint, and conditional relative frequencies cleanly and interprets categorical associations accurately in context.",
      },
    },
  },

  "ccss.math.hss.id.b.6a": {
    materials:
      "scatter-plot graphing grids, finite-difference and ratio tables, model-family reference cards, and graphing calculators",
    teach:
      "When modeling two quantitative variables on a scatter plot, inspect the shape of the paired points before choosing a function family. Points trending along a straight path with nearly constant first differences (change in y per equal step in x) fit a linear model y = mx + b. Points rising to a peak and falling symmetrically (or dipping to a minimum and rising) with constant second differences fit a quadratic model y = ax² + bx + c. Points multiplying by a nearly constant growth or decay factor across equal x-steps fit an exponential model y = a · b^x. Once fitted, substitute valid x-values into the chosen function to answer contextual predictions.",
    guided: {
      prompt:
        "A microbiology lab tracks bacteria colony area (mm²) at elapsed hours t = 0, 1, 2, 3, 4 and records 5, 10, 20, 40, and 80 mm². Which function family and equation accurately model this relationship?",
      choices: [
        "Linear model A(t) = 15t + 5, because area increases every hour",
        "Exponential model A(t) = 5 · 2^t, because area doubles (constant ratio 2) each hour",
        "Quadratic model A(t) = 5t² + 5, because growth speeds up as time increases",
      ],
      correct: 1,
      hint: "Test successive differences (5, 10, 20, 40) versus successive ratios (10/5, 20/10, 40/20, 80/40) to identify the constant pattern.",
    },
    practice: {
      prompt:
        "An autonomous drone records altitude h (meters) at time t = 0, 1, 2, 3, 4 seconds as (0, 2), (1, 17), (2, 22), (3, 17), and (4, 2). Which function family and equation fit these paired data?",
      choices: [
        "Linear model h(t) = 15t + 2, because the first second rises by 15 meters",
        "Exponential model h(t) = 2 · (8.5)^t, because altitude climbs rapidly at t = 1",
        "Quadratic model h(t) = −5t² + 20t + 2, because the heights peak symmetrically",
      ],
      correct: 2,
    },
    sort: {
      prompt:
        "Examine the rate of change or ratio across each paired dataset and match it to the best-fitting function family.",
      pairs: [
        ["(0, 12), (2, 18), (4, 24), (6, 30)", "Linear model (constant first difference)"],
        ["(0, 80), (1, 60), (2, 45), (3, 33.75)", "Exponential decay model (constant ratio 0.75)"],
        ["(0, 5), (1, 14), (2, 17), (3, 14), (4, 5)", "Quadratic model (symmetric peak, constant second difference)"],
        ["(1, 12), (2, 24), (3, 48), (4, 96)", "Exponential growth model (constant ratio 2)"],
      ],
    },
    check: {
      prompt:
        "A roastery models freshly roasted coffee beans cooling above ambient room temperature with the exponential function T(m) = 120(0.8)^m degrees Fahrenheit above room temperature after m minutes. What is the predicted excess temperature after m = 3 minutes?",
      choices: [
        "61.44°F above room temperature",
        "96.00°F above room temperature",
        "72.00°F above room temperature",
      ],
      correct: 0,
    },
    reteach:
      "Run a quick three-step diagnostic whenever paired data have evenly spaced x-values. Step 1: subtract consecutive y-values—if those first differences stay nearly steady, pick Linear. Step 2: if first differences keep changing, subtract the differences themselves—if those second differences stay steady (especially with a peak or valley), pick Quadratic. Step 3: divide consecutive y-values—if those ratios stay nearly steady, pick Exponential. Always verify your final equation by plugging at least two data points back in.",
    transfer: {
      setting: "In a rooftop solar-array study",
      prompt:
        "Engineers log monthly kilowatt-hour output from Month 1 (January) through Month 12 (December): output rises steadily to a summer peak in Month 7, then declines nearly symmetrically through December. Why is a curved (quadratic or periodic) model preferred over a linear model across the full year?",
      choices: [
        "Linear models cannot accept integer inputs like months 1 through 12",
        "Output reverses direction from increasing to decreasing, which a single straight line cannot capture",
        "Solar energy output always doubles every single month, requiring an exponential growth curve",
      ],
      correct: 1,
    },
    show: {
      prompt:
        "Suspension-cable heights above a deck are measured at horizontal stations x = 0 through 6 meters: (0, 30), (1, 20), (2, 14), (3, 12), (4, 14), (5, 20), (6, 30). Identify the exact function family and equation, then predict the cable height at x = 7 meters.",
      choices: [
        "Linear model y = −10x + 30; predicted height −40 m at x = 7",
        "Exponential model y = 30(2/3)^x; predicted height 1.76 m at x = 7",
        "Quadratic model y = 2(x − 3)² + 12; predicted height 44 m at x = 7",
      ],
      correct: 2,
      rubric: {
        what: "representing paired quantitative data on scatter plots, selecting appropriate linear, quadratic, or exponential models, and solving contextual prediction problems",
        notYet:
          "Forces a linear model onto curved or multiplicative data, or confuses first differences with constant multiplicative ratios.",
        partly:
          "Identifies the right function family visually from scatter plots, yet makes algebraic slips when writing the equation or evaluating predictions.",
        yes: "Diagnoses linear, quadratic, and exponential patterns cleanly via scatter shape, differences, or ratios and computes accurate contextual predictions.",
      },
    },
  },

  "ccss.math.hss.id.b.6b": {
    materials:
      "scatter-and-residual paired plot cards, vertical deviation strips, curvature-diagnosis boards, and graphing calculators",
    teach:
      "A residual quantifies how far an individual observation falls vertically from a fitted model: residual = y_observed − ŷ_predicted (remember 'Actual minus Predicted'). A positive residual means the data point lies above the curve (the model underpredicted it); a negative residual means the data point lies below the curve (the model overpredicted it). Plotting residuals against x magnifies hidden structure: random, balanced scatter around the zero line confirms an appropriate model form, whereas a clear U-shape, arch, or systematic wave warns that the chosen function misses curvature and a nonlinear model is needed.",
    guided: {
      prompt:
        "A linear model for training mileage predicts a 10K finish time of ŷ = 42.5 minutes for a runner whose actual recorded time is y = 40.8 minutes. Calculate and interpret this runner's residual.",
      choices: [
        "+1.7 minutes, meaning the runner finished 1.7 minutes slower than predicted",
        "+83.3 minutes, found by summing actual and predicted times",
        "−1.7 minutes, meaning the actual time was 1.7 minutes below the model's prediction",
      ],
      correct: 2,
      hint: "Compute Actual minus Predicted (40.8 − 42.5) and keep the sign carefully.",
    },
    practice: {
      prompt:
        "A student fits a straight line to vehicle braking-distance data across speeds 20, 30, 40, 50, and 60 mph and obtains residuals of +8.2, −2.5, −9.4, −3.1, and +7.6 feet. What does this residual pattern indicate?",
      choices: [
        "The clear U-shaped pattern signals that a linear model is inappropriate and a curved (quadratic) model is needed",
        "The linear model is appropriate because the residuals include both positive and negative values",
        "The braking-distance measurements contain measurement errors and should be deleted",
      ],
      correct: 0,
    },
    sort: {
      prompt:
        "Match each residual calculation or residual-plot diagnostic to the exact statistical conclusion.",
      pairs: [
        ["Residual plot shows random scatter centered near 0 with no curve", "Linear model form is appropriate"],
        ["Residual plot forms an arch (negative at ends, positive in middle)", "Linear model misses curvature; fit a nonlinear model"],
        ["Observed y = 64 while predicted ŷ = 59", "Residual = +5 (model underpredicted)"],
        ["Observed y = 31 while predicted ŷ = 38", "Residual = −7 (model overpredicted)"],
      ],
    },
    check: {
      prompt:
        "A least-squares regression line is ŷ = 3.2x + 14. An observation at x = 5 has an actual value of y = 33.5. What is its exact residual?",
      choices: [
        "−3.5",
        "+3.5",
        "+19.5",
      ],
      correct: 1,
    },
    reteach:
      "Lock in the alphabetical order 'A before P' → Actual minus Predicted (y − ŷ). Always evaluate ŷ first by plugging x into the fitted equation, then subtract ŷ from the observed y. When inspecting a residual plot, imagine tilting the regression line completely flat to become the horizontal zero axis: if the residuals still bend like a smile (U) or frown (arch), the true relationship bends too, even when the original scatter plot looked fairly straight at a glance.",
    transfer: {
      setting: "In a hydrology discharge model",
      prompt:
        "A hydrologist fits a straight line to stream depth versus discharge rate and gets r = 0.94, yet the residuals cluster near +12 at shallow depths, −15 at medium depths, and +14 at deep water. Why should the hydrologist reject the linear model despite r = 0.94?",
      choices: [
        "Correlation coefficients below 0.99 never allow straight-line regression fits",
        "Residuals larger than 10 are mathematically impossible on a least-squares line",
        "High r does not prove linearity; U-shaped residuals demand a nonlinear model",
      ],
      correct: 2,
    },
    show: {
      prompt:
        "The linear model ŷ = −1.5x + 90 predicts tablet battery percentage y after x hours of active use. Three observed points are (10, 77), (20, 56), and (30, 47). Compute all three residuals and interpret the residual for (20, 56).",
      choices: [
        "Residuals are +2, −4, and +2; at 20 hours, observed charge (56%) was 4 percentage points below the predicted 60%",
        "Residuals are −2, +4, and −2; at 20 hours, observed charge (56%) exceeded the predicted 60%",
        "Residuals are +2, +4, and +2; the line underpredicted all three battery measurements",
      ],
      correct: 0,
      rubric: {
        what: "computing residuals (y − ŷ), interpreting their signs, and diagnosing model adequacy from residual plots",
        notYet:
          "Computes predicted minus actual (reversing every sign) or interprets a clear U-shaped residual plot as evidence of a good linear fit.",
        partly:
          "Computes individual residuals accurately, yet relies solely on r instead of residual patterns when diagnosing curvature.",
        yes: "Calculates y − ŷ with exact signs, interprets over- and underprediction cleanly, and diagnoses linear vs. nonlinear fit from residual plots.",
      },
    },
  },

  "ccss.math.hss.id.b.6c": {
    materials:
      "transparent line-of-fit rulers, centroid (x̄, ȳ) anchor markers, least-squares formula cards, and graphing calculators",
    teach:
      "When a scatter plot displays a roughly straight-line trend, we fit a linear function ŷ = b_0 + b_1 x that tracks the central path of the data. Formally, the least-squares regression line minimizes the sum of squared vertical residuals, always passes directly through the centroid (x̄, ȳ), and has slope b_1 = r · (s_y / s_x) and intercept b_0 = ȳ − b_1 x̄. A fitted line produces reliable predictions inside the observed x-range (interpolation), whereas projecting far outside the observed data range (extrapolation) risks unrealistic results if the underlying pattern changes.",
    guided: {
      prompt:
        "A greenhouse study of daily light hours (x) and tomato yield (y, kg) has means x̄ = 8 hours, ȳ = 26 kg, and least-squares slope b_1 = 2.5 kg/hr. Find the y-intercept b_0 and the complete least-squares equation.",
      choices: [
        "ŷ = 2.5x + 6, because b_0 = 26 − 2.5(8) = 6",
        "ŷ = 2.5x + 26, because ȳ serves directly as the y-intercept",
        "ŷ = 2.5x − 57, because b_0 = 8 − 2.5(26) = −57",
      ],
      correct: 0,
      hint: "Since the least-squares line passes through (x̄, ȳ) = (8, 26), substitute x = 8 and y = 26 into y = 2.5x + b_0 to solve for b_0.",
    },
    practice: {
      prompt:
        "A linear scatter plot of weekly lab-review hours (x, ranging from 1 to 6) and quiz score (y) tracks tightly through two representative anchor points on the central trend: (2, 68) and (5, 86). Which linear equation fits this trend?",
      choices: [
        "ŷ = 6x + 68",
        "ŷ = 6x + 56",
        "ŷ = 18x + 32",
      ],
      correct: 1,
    },
    sort: {
      prompt:
        "Use the centroid property b_0 = ȳ − b_1 x̄ to match each set of summary values to its exact least-squares regression line.",
      pairs: [
        ["x̄ = 4, ȳ = 15, slope b_1 = 3", "ŷ = 3x + 3"],
        ["x̄ = 10, ȳ = 50, slope b_1 = −2", "ŷ = −2x + 70"],
        ["x̄ = 6, ȳ = 20, slope b_1 = 1.5", "ŷ = 1.5x + 11"],
        ["x̄ = 8, ȳ = 12, slope b_1 = −0.5", "ŷ = −0.5x + 16"],
      ],
    },
    check: {
      prompt:
        "Summary statistics for 40 apartments relating floor area x (sq ft) to monthly rent y ($) are x̄ = 800, s_x = 120, ȳ = 1,600, s_y = 240, and r = 0.85. What is the exact least-squares slope b_1 = r(s_y / s_x)?",
      choices: [
        "$0.425 per sq ft",
        "$0.85 per sq ft",
        "$1.70 per sq ft",
      ],
      correct: 2,
    },
    reteach:
      "Treat the centroid (x̄, ȳ) as the pivot pin of every least-squares regression line. First lock down the slope—either by computing b_1 = r(s_y / s_x) from summary statistics (putting s_y on top and s_x on bottom, matching rise over run!) or Δy / Δx from two well-balanced trend points. Next plug (x̄, ȳ) into ŷ = b_1 x + b_0 to solve for b_0. Finally, check that your prediction x-value stays inside the observed domain before trusting the model.",
    transfer: {
      setting: "In a sports-hydration study",
      prompt:
        "Field data collected on outdoor practices between 60°F and 85°F fit the line ŷ = 1.4t − 52, predicting fluid intake in ounces per hour at temperature t (°F). Why is plugging t = 20°F into this equation to predict −24 oz/hr invalid?",
      choices: [
        "20°F lies far below the 60°F–85°F data range, yielding an unphysical negative intake",
        "The slope 1.4 is too small to remain accurate at freezing temperatures below 32°F",
        "Linear models can only predict values that appeared directly in the original sample",
      ],
      correct: 0,
    },
    show: {
      prompt:
        "Solar-panel capacity x (kW) and monthly electricity bill y ($) for 30 homes show a linear association with x̄ = 5 kW, s_x = 2 kW, ȳ = $110, s_y = $30, and r = −0.80. Derive the exact least-squares regression equation.",
      choices: [
        "ŷ = −12x + 110",
        "ŷ = −12x + 170",
        "ŷ = −0.053x + 110.27",
      ],
      correct: 1,
      rubric: {
        what: "fitting linear functions to linear scatter plots using anchor points or summary statistics and recognizing extrapolation limits",
        notYet:
          "Inverts s_x / s_y when computing b_1, uses ȳ directly as b_0, or treats far extrapolated negative outputs as valid predictions.",
        partly:
          "Computes the least-squares slope accurately, yet slips on the sign when solving b_0 = ȳ − b_1 x̄ with negative slopes.",
        yes: "Computes slope and intercept accurately from points or summary statistics via (x̄, ȳ) and respects interpolation versus extrapolation limits.",
      },
    },
  },

  "ccss.math.hss.id.c.7": {
    materials:
      "slope-and-intercept sentence frames, unit-fraction ratio strips, contextual regression cards, and calculators",
    teach:
      "Every coefficient in a linear regression equation ŷ = b_1 x + b_0 carries specific measurement units and statistical (not exact) language. The slope b_1 represents the predicted average change in y (in y-units) for every 1-unit increase in x; writing 'predicted' or 'on average' reflects real-world scatter around the line. The y-intercept b_0 represents the predicted value of y when x = 0—always check whether x = 0 is physically sensible and close to the observed data before interpreting b_0 literally.",
    guided: {
      prompt:
        "Wind-turbine output data recorded for wind speeds w between 4 m/s and 16 m/s follow the fitted model P̂ = 42w − 110 (kilowatts). How should an engineer interpret the slope 42 and the y-intercept −110?",
      choices: [
        "Each +1 kW of power pushes wind speed up by 42 m/s, starting from −110 m/s",
        "Each +1 m/s predicts +42 kW on average; −110 kW at 0 m/s is invalid extrapolation",
        "The turbine absorbs exactly 110 kW from the grid whenever the wind hits 42 m/s",
      ],
      correct: 1,
      hint: "Attach y-units (kW) per 1 x-unit (1 m/s) to the slope, and check whether 0 m/s falls inside the observed 4–16 m/s range.",
    },
    practice: {
      prompt:
        "A fleet manager models resale price of delivery vans aged 0 to 10 years with V̂ = −2,450a + 38,200, where a is age in years and V̂ is predicted resale value in dollars. Which interpretation matches both parameters?",
      choices: [
        "A van loses $38,200 every year in value from a starting resale price of $2,450",
        "Every van sells for exactly $38,200 minus $2,450 times its age with zero scatter",
        "A new van predicts $38,200, dropping on average by $2,450 each additional year",
      ],
      correct: 2,
    },
    sort: {
      prompt:
        "Match each fitted regression parameter in context to its accurate interpretation.",
      pairs: [
        ["Slope −3.5 in Temp (°F) = −3.5(Elevation in 1,000 ft) + 74", "Predicted drop of 3.5°F per additional 1,000 ft of elevation"],
        ["Intercept 74 in Temp (°F) = −3.5(Elevation in 1,000 ft) + 74", "Predicted sea-level (0 ft) temperature of 74°F"],
        ["Slope −6.2 in MPG = −6.2(Weight in tons) + 46", "Predicted drop of 6.2 mpg per additional ton of vehicle weight"],
        ["Slope 1.4 in Score = 1.4(Practice hours) + 58", "Predicted average gain of 1.4 points per additional practice hour"],
      ],
    },
    check: {
      prompt:
        "Anthropologists model adult stature ĥ = 0.52f + 34 (inches) from femur length f (inches, observed across 14 to 22 in). Why should the y-intercept 34 inches NOT be interpreted literally in context?",
      choices: [
        "A 0-inch femur is biologically impossible and lies far outside the 14–22 in range",
        "A slope of 0.52 below 1 makes the vertical intercept mathematically undefined",
        "Positive intercepts cannot be interpreted whenever heights are measured in inches",
      ],
      correct: 0,
    },
    reteach:
      "Write the slope as a unit-labeled fraction—(b_1 in y-units) / (1 in x-units)—to prevent reversing x and y. Then plug that fraction into a clean sentence: 'For each additional [1 x-unit], the predicted [y-variable] changes by [b_1 y-units] on average.' Next test x = 0 in context: if x = 0 is realistic and near the data (like a brand-new 0-year-old van or sea level at 0 ft), interpret b_0; if x = 0 is absurd (like a 0-inch femur or a 0-pound car), flag it as a mathematical anchor with no literal meaning.",
    transfer: {
      setting: "In an aerospace thermal lab",
      prompt:
        "For heat-shield tiles between 10 mm and 25 mm thick, interior peak temperature follows T̂ = −4.8d + 165 (°C), where d is thickness in mm. How much lower is the predicted peak temperature for a 20 mm tile compared with a 15 mm tile?",
      choices: [
        "4.8°C lower",
        "24.0°C lower",
        "141.0°C lower",
      ],
      correct: 1,
    },
    show: {
      prompt:
        "A utility models daily water demand Ŵ = 0.85t + 12.4 (million gallons) from daily high temperature t (°F, observed 55°F to 95°F). Interpret the slope 0.85 in context and compute predicted demand on an 80°F day.",
      choices: [
        "Demand rises by 12.4 million gallons per °F; predicted demand at 80°F is 80.4 million gallons",
        "Demand rises by 0.85°F per million gallons; predicted demand at 80°F is 68.0 million gallons",
        "Demand rises on average by 0.85 million gallons per additional °F; predicted demand at 80°F is 80.4 million gallons",
      ],
      correct: 2,
      rubric: {
        what: "interpreting the slope and y-intercept of a linear regression model accurately in context units",
        notYet:
          "Reverses explanatory and response units in slope statements, swaps slope and intercept, or interprets impossible x = 0 intercepts literally.",
        partly:
          "Interprets slope numerically with correct units, yet omits probabilistic framing ('predicted / on average') or misjudges intercept plausibility.",
        yes: "Interprets slope and intercept accurately in context units, distinguishes plausible from unphysical intercepts, and computes contextual differences cleanly.",
      },
    },
  },

  "ccss.math.hss.id.c.8": {
    materials:
      "correlation-benchmark scatter decks, standardized z-product calculation sheets, outlier-sensitivity sliders, and scientific calculators",
    teach:
      "Pearson's correlation coefficient r = [1 / (n − 1)] Σ z_x z_y = Σ(x − x̄)(y − ȳ) / √[Σ(x − x̄)² · Σ(y − ȳ)²] ranges strictly from −1 to +1 and quantifies both the direction (sign) and strength (|r| near 1 means tight straight-line clustering; near 0 means weak linear trend) of a linear relationship. Because r relies on standardized z-scores, it has no units—converting meters to feet or Celsius to Fahrenheit leaves r unchanged—and swapping x and y gives the identical r. Crucially, r detects only linear patterns (a perfect symmetric parabola has r = 0) and is highly sensitive to single extreme outliers.",
    guided: {
      prompt:
        "Four paired measurements are (2, 3), (4, 7), (6, 5), and (8, 9), giving x̄ = 5, ȳ = 6, Σ(x − x̄)² = 20, Σ(y − ȳ)² = 20, and Σ(x − x̄)(y − ȳ) = 16. Compute the exact correlation coefficient r.",
      choices: [
        "r = 0.64 (from 16 / 25)",
        "r = 1.25 (from 20 / 16)",
        "r = 0.80 (from 16 / 20)",
      ],
      correct: 2,
      hint: "Evaluate the denominator √(20 × 20) = 20 first, then divide the cross-product sum 16 by 20.",
    },
    practice: {
      prompt:
        "A botanist measures leaf length in centimeters and stem height in millimeters for 60 ferns and computes r = 0.84. If both measurements are converted into inches, what is the new correlation coefficient?",
      choices: [
        "r = 0.84, because correlation is unitless and unchanged by positive rescaling",
        "r = 0.33, because converting centimeters to inches divides r by 2.54",
        "r = 0.033, because converting millimeters to inches divides r by 25.4",
      ],
      correct: 0,
    },
    sort: {
      prompt:
        "Match each scatter-plot pattern to the most plausible value of Pearson's correlation coefficient r.",
      pairs: [
        ["Tight downward-sloping straight band of points", "r = −0.94"],
        ["Moderate upward-sloping cloud with noticeable scatter", "r = 0.62"],
        ["Exact symmetric U-shaped parabola centered around x = 0", "r = 0.00"],
        ["Tight upward-sloping straight band of points", "r = 0.96"],
      ],
    },
    check: {
      prompt:
        "An automotive dynamometer scatter plot of engine RPM versus fuel efficiency displays a tight straight-line downward trend with r = −0.88. Which statement interprets r = −0.88 accurately?",
      choices: [
        "Weak linear relationship, because −0.88 is a negative value lying well below 0",
        "Strong negative linear association: higher RPM pairs closely with lower efficiency",
        "Each 1-unit increase in engine RPM lowers fuel efficiency by exactly 0.88 mpg",
      ],
      correct: 1,
    },
    reteach:
      "Always pair r with a quick look at the scatter plot itself! Remember four golden properties of r: (1) bounds −1 ≤ r ≤ 1, where closeness to ±1 measures linear tightness (so −0.88 is stronger than +0.65); (2) no units and unaffected by rescaling or swapping x and y; (3) blind to symmetric curves (curved relationships can score r ≈ 0); and (4) fragile around outliers. When computing r by hand from (x, y), find x̄ and ȳ first, list deviations (x − x̄) and (y − ȳ), then divide Σ(dx · dy) by √(Σdx² · Σdy²).",
    transfer: {
      setting: "In a mountain climate-station audit",
      prompt:
        "Across 15 weather stations, elevation and annual snowfall have a strong linear correlation r = 0.91. A clerk accidentally types 900 inches instead of 90 inches for one low-elevation valley station. How does this single high-leverage typo affect r?",
      choices: [
        "r rises closer to 1.00 because 900 is a large positive number",
        "r stays unchanged at 0.91 because 14 of the 15 stations are unaffected",
        "r drops sharply toward 0 because correlation is strongly pulled by extreme off-trend outliers",
      ],
      correct: 2,
    },
    show: {
      prompt:
        "Compute the exact correlation coefficient r for the five paired observations (1, 1), (2, 3), (3, 2), (4, 4), and (5, 5) — where x̄ = 3, ȳ = 3, Σ(x − x̄)² = 10, and Σ(y − ȳ)² = 10 — and interpret both sign and strength.",
      choices: [
        "r = 0.90 (from 9 / 10), indicating a strong positive linear association",
        "r = 0.80 (from 8 / 10), indicating a moderate negative linear association",
        "r = 1.00 (from 10 / 10), indicating all five points lie on a single line",
      ],
      correct: 0,
      rubric: {
        what: "computing Pearson's correlation coefficient r and interpreting direction, linear strength, unit invariance, and outlier sensitivity",
        notYet:
          "Confuses correlation r with regression slope, reads negative r values like −0.88 as weak, or scales r when measurement units change.",
        partly:
          "Interprets sign and magnitude of r accurately on linear clouds, yet misses curvature blindness or makes arithmetic slips in Σ(dx · dy) / √(Σdx² · Σdy²).",
        yes: "Calculates r accurately from paired data or standardized scores and interprets direction, linear strength, unit invariance, and outlier effects soundly.",
      },
    },
  },

  "ccss.math.hss.id.c.9": {
    materials:
      "correlation-vs-causation case decks, confounding-diagram mats, directed-arrow causal cards, and study-redesign prompts",
    teach:
      "A strong correlation coefficient (even r = 0.95) demonstrates only that two variables move together—never that changes in x directly cause changes in y. Strong observational associations frequently arise from three non-causal pathways: common response (a third lurking or confounding variable drives both x and y), reverse causation (y actually drives x), or sheer coincidence in large datasets. Establishing cause and effect requires eliminating confounders through a well-controlled randomized experiment rather than relying on an observational scatter plot alone.",
    guided: {
      prompt:
        "Twelve months of municipal data reveal r = 0.93 between monthly iced-coffee sales and lifeguard rescues at public pools. Which explanation accurately accounts for this strong correlation?",
      choices: [
        "Lurking variable: summer heat raises both iced-coffee buying and pool crowds",
        "Direct causation: caffeine from iced coffee causes swimmers to need rescuing",
        "Reverse causation: pool rescues motivate bystanders to purchase iced coffee",
      ],
      correct: 0,
      hint: "Ask what seasonal third factor naturally rises in July and drops in January alongside both iced coffee and swimming.",
    },
    practice: {
      prompt:
        "Across 50 school districts, average books per household correlates strongly (r = 0.78) with high-school reading scores. Why does this evidence alone fall short of proving that mailing free books to homes causes the entire score increase?",
      choices: [
        "Correlation must exceed r = 0.90 before supporting a direct causal relationship",
        "Confounders like household income and school funding vary with both books and scores",
        "Scatter plots with only 50 districts are too small to calculate a valid correlation",
      ],
      correct: 1,
    },
    sort: {
      prompt:
        "Match each observed statistical relationship to its most accurate causal or non-causal explanation.",
      pairs: [
        ["Number of fire engines sent vs. property damage (r = 0.87)", "Common response: larger fires draw more engines and cause more damage"],
        ["Patients taking prescription painkillers report higher pain levels", "Reverse causation: severe pain prompts patients to take painkillers"],
        ["Stork nesting counts vs. human births across 15 European counties", "Confounding by land area and rural population size"],
        ["Randomly assigned peer-tutoring cohort outperforms control by +11 pts", "Randomized controlled experiment supports a causal claim"],
      ],
    },
    check: {
      prompt:
        "A wearable-tracker blog finds r = −0.81 between daily step counts and resting blood pressure among voluntary app users and headlines 'Walking 10,000 steps lowers blood pressure.' What additional evidence is required to support that causal headline?",
      choices: [
        "Recomputing the correlation using total kilometers walked instead of step counts",
        "Gathering observational tracker logs from 10,000 more voluntary app subscribers",
        "Randomly assigning comparable volunteers to step targets versus a control group",
      ],
      correct: 2,
    },
    reteach:
      "Whenever you see a strong observational link between X and Y, sketch a quick triangle with X and Y at the bottom corners and a question mark Z at the top peak. Ask two diagnostic questions: (1) Could some hidden Z (like temperature, wealth, age, or city size) push both X and Y up together? (2) Could the arrow actually point backward from Y to X? Unless a randomized experiment broke the tie between Z and treatment assignment, replace causal words like 'causes' or 'reduces' with honest association wording like 'is associated with.'",
    transfer: {
      setting: "In an urban-economics policy briefing",
      prompt:
        "Across 40 metropolitan areas, higher public-transit ridership correlates strongly with lower household car ownership (r = −0.84). Why should planners avoid assuming that adding bus lines alone will automatically cause matching drops in car ownership?",
      choices: [
        "Confounders like urban density and parking costs drive both transit use and car rates",
        "A negative correlation indicates adding bus routes actually causes car ownership to rise",
        "Because −0.84 does not reach −1.00, transit ridership and car rates are unrelated",
      ],
      correct: 0,
    },
    show: {
      prompt:
        "A district observes r = 0.86 between weekly hours in an optional after-school coding studio and math GPA. Identify a realistic confounding variable and specify an experimental change that could test a genuine causal effect.",
      choices: [
        "Confounder: school enrollment size; Fix: survey coding hours across four neighboring districts",
        "Confounder: prior math interest; Fix: randomly assign interested applicants to studio vs. waitlist",
        "Confounder: homework grading scale; Fix: inspect a residual plot for current studio members",
      ],
      correct: 1,
      rubric: {
        what: "distinguishing correlation from causation, identifying confounding and reverse-causation mechanisms, and specifying randomized experimental tests",
        notYet:
          "Equates strong r values (|r| > 0.8) with proof of causation or proposes larger observational samples as a cure for confounding.",
        partly:
          "States correctly that correlation does not prove causation, yet struggles to name a specific plausible confounder or design a randomized test.",
        yes: "Distinguishes association from causation sharply, identifies realistic confounding or reverse-causation pathways, and outlines valid randomized controls.",
      },
    },
  },

  // =========================================================================
  // USING PROBABILITY TO MAKE DECISIONS (HSS.MD — 8 skills)
  // =========================================================================

  "ccss.math.hss.md.a.1": {
    materials:
      "random-variable mapping cards, probability-histogram grids, distribution-validity checklists, and calculators",
    teach:
      "A discrete random variable X assigns a specific numerical value to every outcome in a sample space (for instance, X = number of defective chips in a 3-chip batch). Its probability distribution pairs every possible value x with its probability P(X = x), and can be displayed as a probability histogram whose bar heights equal P(X = x). Every valid discrete probability distribution must satisfy two strict rules: (1) every individual probability satisfies 0 ≤ P(X = x) ≤ 1, and (2) all probabilities across the complete support sum to exactly 1.",
    guided: {
      prompt:
        "An electronics inspector tests 3 independent microchips; let X be the number of defective chips, with P(X = 0) = 0.512, P(X = 1) = 0.384, and P(X = 2) = 0.096. What must P(X = 3) equal for this distribution to be valid?",
      choices: [
        "0.080",
        "0.008",
        "0.016",
      ],
      correct: 1,
      hint: "Add the three given probabilities (0.512 + 0.384 + 0.096) and subtract their sum from 1.000.",
    },
    practice: {
      prompt:
        "Three tables propose probability distributions for a discrete random variable Y taking values {0, 1, 2, 3}: Table A lists (0.25, 0.30, 0.35, 0.15); Table B lists (0.40, 0.45, 0.25, −0.10); Table C lists (0.15, 0.35, 0.30, 0.20). Which table defines a valid probability distribution?",
      choices: [
        "Table A, because every entry is positive and under 1",
        "Table B, because its four entries sum to exactly 1.00",
        "Table C, because every entry lies in [0, 1] and the probabilities sum to 1.00",
      ],
      correct: 2,
    },
    sort: {
      prompt:
        "Match each discrete random variable definition to its exact set of possible numerical values (support).",
      pairs: [
        ["X = number of heads in 3 coin flips", "{0, 1, 2, 3}"],
        ["Y = sum of two fair 4-sided dice (faces 1 to 4)", "{2, 3, 4, 5, 6, 7, 8}"],
        ["Z = red marbles when drawing 2 without replacement from 1 red, 3 blue", "{0, 1}"],
        ["W = absolute difference between two standard 6-sided dice", "{0, 1, 2, 3, 4, 5}"],
      ],
    },
    check: {
      prompt:
        "A game spinner has four equal-area sectors labeled $0, $2, $2, and $6; let X represent the dollar payout from one spin. Which probability distribution describes X?",
      choices: [
        "P(X = 0) = 0.25, P(X = 2) = 0.50, P(X = 6) = 0.25",
        "P(X = 0) = 1/3, P(X = 2) = 1/3, P(X = 6) = 1/3",
        "P(X = 0) = 0.25, P(X = 2) = 0.25, P(X = 6) = 0.50",
      ],
      correct: 0,
    },
    reteach:
      "Treat a random variable like a translation rule turning words or events into numbers: first list the underlying sample space, write the numerical value next to every outcome, and group identical numbers together so their probabilities merge (like two $2 sectors combining to 2/4 = 0.50). Before plotting the probability histogram, run the two-second audit: 'Are all probabilities between 0 and 1? Do they sum to exactly 1.00?'",
    transfer: {
      setting: "In an emergency-clinic staffing model",
      prompt:
        "Let N be hourly ambulance arrivals with P(N = 0) = 0.22, P(N = 1) = 0.38, P(N = 2) = 0.25, P(N = 3) = 0.11, and P(N ≥ 4) = k. Find k and the probability P(N ≥ 2) of at least two arrivals.",
      choices: [
        "k = 0.04 and P(N ≥ 2) = 0.36",
        "k = 0.04 and P(N ≥ 2) = 0.40",
        "k = 0.14 and P(N ≥ 2) = 0.50",
      ],
      correct: 1,
    },
    show: {
      prompt:
        "Two fair 4-sided dice (faces 1–4) are rolled, generating 16 equally likely pairs, and M is defined as the maximum of the two faces. Identify the exact distribution of M and calculate P(M ≥ 3).",
      choices: [
        "P(1) = 1/4, P(2) = 1/4, P(3) = 1/4, P(4) = 1/4; P(M ≥ 3) = 0.50",
        "P(1) = 4/16, P(2) = 4/16, P(3) = 4/16, P(4) = 4/16; P(M ≥ 3) = 0.50",
        "P(1) = 1/16, P(2) = 3/16, P(3) = 5/16, P(4) = 7/16; P(M ≥ 3) = 12/16 = 0.75",
      ],
      correct: 2,
      rubric: {
        what: "defining discrete random variables, verifying probability-distribution axioms, and mapping sample spaces to distributions",
        notYet:
          "Assigns equal probabilities to unequal outcome groups, accepts negative values or sums unequal to 1, or omits boundary values from the support.",
        partly:
          "Solves for missing probabilities cleanly via ΣP = 1, yet slips when aggregating multiple sample-space pairs into one value of a random variable.",
        yes: "Defines random variables cleanly over sample spaces, verifies both distribution axioms, and calculates exact probability distributions and compound probabilities.",
      },
    },
  },

  "ccss.math.hss.md.a.2": {
    materials:
      "weighted-average balance strips, expected-value multiplication tables, probability histogram boards, and calculators",
    teach:
      "The expected value E(X)—also written as the distribution mean μ_X—is the probability-weighted average of all possible values of a discrete random variable: E(X) = Σ [x · P(X = x)]. Visually, E(X) marks the exact balance point (fulcrum) of the probability histogram. Crucially, expected value describes the long-run average outcome across very many independent repetitions, not a prediction for a single trial—it often equals a decimal that can never happen on any one trial, such as E(X) = 3.5 for a fair six-sided die.",
    guided: {
      prompt:
        "Daily server maintenance tickets X follow the distribution: 0 tickets (0.30), 1 ticket (0.40), 2 tickets (0.20), and 3 tickets (0.10). Compute the expected number of tickets per day, E(X).",
      choices: [
        "1.5 tickets per day",
        "1.0 ticket per day",
        "1.1 tickets per day",
      ],
      correct: 2,
      hint: "Multiply each ticket count by its own probability (0×0.30, 1×0.40, 2×0.20, 3×0.10) and sum the four products.",
    },
    practice: {
      prompt:
        "A delivery drone completes X trips per charge with distribution: 4 trips (0.20), 5 trips (0.45), and 6 trips (0.35). Calculate the expected value E(X).",
      choices: [
        "5.15 trips per charge",
        "5.00 trips per charge",
        "5.35 trips per charge",
      ],
      correct: 0,
    },
    sort: {
      prompt:
        "Compute E(X) = Σ [x · P(X = x)] to match each discrete probability distribution to its exact expected value.",
      pairs: [
        ["X = 0 (0.40), 2 (0.35), 4 (0.25)", "E(X) = 1.70"],
        ["X = 10 (0.50), 20 (0.30), 30 (0.20)", "E(X) = 17.0"],
        ["X = −2 (0.60), 5 (0.40)", "E(X) = 0.80"],
        ["X = 1 (0.25), 3 (0.25), 7 (0.50)", "E(X) = 4.50"],
      ],
    },
    check: {
      prompt:
        "A prize wheel yields only payouts of $0, $2, or $10, yet its expected value is E(X) = $3.40. Which interpretation of $3.40 is mathematically sound?",
      choices: [
        "The single most probable payout on any spin is $3.40",
        "Over a very large number of independent spins, the average payout per spin approaches $3.40",
        "After ten spins, a player is guaranteed to collect exactly $34.00",
      ],
      correct: 1,
    },
    reteach:
      "Set up a three-column table labeled Value (x), Probability P(x), and Product x · P(x). Multiply straight across each row, then sum only the third column—never average the first column directly unless every probability is identical! Finally check reasonableness: E(X) must sit between the smallest and largest x-values, pulled closest to whichever outcomes carry the heaviest probabilities.",
    transfer: {
      setting: "In an actuarial warranty desk",
      prompt:
        "Annual repair cost C per dishwasher has probability distribution: $0 (0.82), $150 (0.12), and $400 (0.06). What is the expected annual repair cost per covered dishwasher?",
      choices: [
        "$183.33 per dishwasher",
        "$24.00 per dishwasher",
        "$42.00 per dishwasher",
      ],
      correct: 2,
    },
    show: {
      prompt:
        "A classmate computes the expected value of X = 1 (0.70), 5 (0.20), 9 (0.10) as (1 + 5 + 9) / 3 = 5.0. Find the true expected value E(X) and explain why 5.0 is inaccurate.",
      choices: [
        "E(X) = 2.6; the unweighted average 5.0 wrongly treats all three values as equally likely instead of weighting 1 by 0.70",
        "E(X) = 3.0; 5.0 is inaccurate because expected value should always equal the median of the probabilities",
        "E(X) = 5.0; the classmate's calculation is accurate because 1, 5, and 9 are evenly spaced",
      ],
      correct: 0,
      rubric: {
        what: "calculating expected value as the probability-weighted mean of a distribution and interpreting it as a long-run average",
        notYet:
          "Computes an unweighted mean of the possible values, sums x without multiplying by P(x), or assumes E(X) must match a single attainable outcome.",
        partly:
          "Executes Σ x · P(x) accurately for positive integers, yet slips on negative values or describes E(X) as a guaranteed short-run total.",
        yes: "Calculates E(X) cleanly across positive and negative values and interprets it accurately as the long-run balance point of the distribution.",
      },
    },
  },

  "ccss.math.hss.md.a.3": {
    materials:
      "sample-space tree templates, combinatorics-to-distribution mats, fair-die/spinner kits, and scientific calculators",
    teach:
      "Building a theoretical probability distribution starts directly from the physical or mathematical rules of a chance process rather than a pre-made table. First list or count every outcome in the theoretical sample space using grids, probability trees, or combinations. Second assign the random variable value to each outcome and sum matching probabilities to construct the full table (verifying ΣP(x) = 1). Third compute E(X) = Σ [x · P(X = x)]. For example, rolling one fair 4-sided die with faces {1, 2, 3, 4} has P(x) = 1/4 for each face and theoretical mean E(X) = (1 + 2 + 3 + 4)/4 = 2.5.",
    guided: {
      prompt:
        "A fair coin is tossed twice: getting 2 heads wins $6, getting 1 head wins $2, and getting 0 heads wins $0. Derive the theoretical probabilities from {HH, HT, TH, TT} and find the expected payout E(W).",
      choices: [
        "P($6) = 1/4, P($2) = 1/2, P($0) = 1/4; E(W) = $2.50",
        "P($6) = 1/3, P($2) = 1/3, P($0) = 1/3; E(W) = $2.67",
        "P($6) = 1/4, P($2) = 1/4, P($0) = 1/2; E(W) = $2.00",
      ],
      correct: 0,
      hint: "Two of the four equally likely coin sequences (HT and TH) yield 1 head, so P($2) = 2/4 = 1/2.",
    },
    practice: {
      prompt:
        "A pouch holds 3 gold tokens ($10 each) and 5 silver tokens ($2 each). Two tokens are drawn together without replacement, and T is their combined dollar value ($20, $12, or $4). Using C(8,2) = 28 total pairs, find the theoretical expected value E(T).",
      choices: [
        "$12.00",
        "$10.00 (from P(20) = 3/28, P(12) = 15/28, P(4) = 10/28)",
        "$8.00 (from P(20) = 3/28, P(12) = 10/28, P(4) = 15/28)",
      ],
      correct: 1,
    },
    sort: {
      prompt:
        "A fair 12-sided die ({1..12}) awards 9 points for multiples of 4 ({4, 8, 12}), 4 points for any odd roll, and 2 points for the remaining evens ({2, 6, 10}). Match each theoretical quantity to its exact value.",
      pairs: [
        ["Probability of earning 9 points", "1/4 (or 0.25)"],
        ["Probability of earning 4 points", "1/2 (or 0.50)"],
        ["Contribution of the 9-point outcome to E(X)", "2.25 points"],
        ["Complete theoretical expected score E(X)", "4.75 points"],
      ],
    },
    check: {
      prompt:
        "A fair spinner is partitioned into 5 equal sectors marked 0, 0, 5, 5, and 15. Build its theoretical probability distribution and calculate the expected value E(X).",
      choices: [
        "E(X) = 6.67, by averaging the three unique labels (0 + 5 + 15) / 3",
        "E(X) = 3.0, by multiplying 15 by 1/5 only",
        "E(X) = 5.0, from 0(2/5) + 5(2/5) + 15(1/5)",
      ],
      correct: 2,
    },
    reteach:
      "Always build theoretical distributions in two disciplined stages: Stage 1 is pure probability (count outcomes carefully with a grid, tree, or nCr and check that all row probabilities add to 1); Stage 2 is pure expectation (multiply x · P(x) and add). Keeping Stage 1 completely verified before starting Stage 2 catches missing permutations like HT vs. TH or uncounted combinations before they distort E(X).",
    transfer: {
      setting: "In a genetics breeding simulation",
      prompt:
        "Crossing two heterozygous pea plants (Aa × Aa) produces theoretical offspring genotypes AA (2 dominant alleles, prob 1/4), Aa (1 dominant allele, prob 1/2), and aa (0 dominant alleles, prob 1/4). Let D be the number of dominant alleles in a random offspring. What is the theoretical expected value E(D)?",
      choices: [
        "1.0 dominant allele",
        "1.5 dominant alleles",
        "0.75 dominant alleles",
      ],
      correct: 0,
    },
    show: {
      prompt:
        "A fair 6-sided die is rolled once in a physics-club game: rolling 6 earns 12 points, rolling 4 or 5 earns 3 points, and rolling 1, 2, or 3 earns 0 points. Construct the exact theoretical probability distribution and find E(score).",
      choices: [
        "P(12) = 1/6, P(3) = 1/6, P(0) = 4/6; E(score) = 2.5 points",
        "P(12) = 1/6, P(3) = 2/6, P(0) = 3/6; E(score) = 3.0 points",
        "P(12) = 1/3, P(3) = 1/3, P(0) = 1/3; E(score) = 5.0 points",
      ],
      correct: 1,
      rubric: {
        what: "deriving theoretical probability distributions from specified chance models and computing their expected values",
        notYet:
          "Treats distinct outcome values as equally likely without enumerating the underlying sample space, or omits checking ΣP(x) = 1.",
        partly:
          "Builds accurate theoretical probabilities for simple dice or coin models, yet slips on without-replacement combinations or multi-way groupings.",
        yes: "Enumerates sample spaces rigorously via grids, trees, or combinations, builds verified theoretical distributions, and calculates exact expected values.",
      },
    },
  },

  "ccss.math.hss.md.a.4": {
    materials:
      "observed-frequency tally tables, relative-frequency conversion mats, historical log datasets, and calculators",
    teach:
      "In real operations—like hospital triage, transit delays, or retail order sizes—exact theoretical formulas are rarely known beforehand. Instead, we build an empirical probability distribution from historical records by dividing each category's observed frequency f_x by the total number of trials n: P̂(X = x) = f_x / n. Computing the empirical expected value Ê(X) = Σ [x · P̂(X = x)] yields the exact sample mean of the recorded trials and forecasts the average outcome over future comparable trials—assuming underlying conditions remain similar.",
    guided: {
      prompt:
        "Over 200 operating days, a commuter train logged 0 delays on 110 days, 1 delay on 60 days, 2 delays on 20 days, and 3 delays on 10 days. Compute the empirical probabilities and expected delays per day Ê(X).",
      choices: [
        "1.50 delays per day",
        "0.65 delays per day (from 0×0.55 + 1×0.30 + 2×0.10 + 3×0.05)",
        "0.55 delays per day (the probability of zero delays)",
      ],
      correct: 1,
      hint: "Divide each day count by 200 to get 0.55, 0.30, 0.10, and 0.05, then multiply each by 0, 1, 2, and 3 and add.",
    },
    practice: {
      prompt:
        "A waterfront bike-share kiosk logs 250 group rentals: 125 rent 1 bike, 75 rent 2 bikes, 35 rent 3 bikes, and 15 rent 4 bikes. Calculate the empirical expected number of bikes per rental.",
      choices: [
        "2.50 bikes per rental",
        "1.50 bikes per rental",
        "1.76 bikes per rental",
      ],
      correct: 2,
    },
    sort: {
      prompt:
        "A tech-support center records 400 calls by number of transfers: 0 transfers (240 calls), 1 transfer (100 calls), 2 transfers (44 calls), and 3 transfers (16 calls). Match each category to its empirical probability and expected-value contribution.",
      pairs: [
        ["0 transfers (240 of 400 calls)", "P̂ = 0.60, contribution 0.00"],
        ["1 transfer (100 of 400 calls)", "P̂ = 0.25, contribution 0.25"],
        ["2 transfers (44 of 400 calls)", "P̂ = 0.11, contribution 0.22"],
        ["3 transfers (16 of 400 calls)", "P̂ = 0.04, contribution 0.12"],
      ],
    },
    check: {
      prompt:
        "A neighborhood bakery logs 500 weekday morning orders: 200 buy 1 item, 180 buy 2 items, 90 buy 3 items, and 30 buy 4 items. What is the empirical expected number of items per order?",
      choices: [
        "1.90 items per order",
        "2.50 items per order",
        "1.60 items per order",
      ],
      correct: 0,
    },
    reteach:
      "Notice a handy computational shortcut that verifies your empirical work two ways: Method 1 divides each frequency by n first to form empirical probabilities P̂(x), then sums x · P̂(x). Method 2 multiplies each value x by its raw frequency f_x, adds those products, and divides the total by n at the very end. Both methods must return the exact same decimal—and always double-check that the frequencies f_x sum to n before starting.",
    transfer: {
      setting: "In an emergency-department triage log",
      prompt:
        "Across 1,000 recorded visits, triage severity scores are Level 1 (150 visits), Level 2 (350 visits), Level 3 (320 visits), and Level 4 (180 visits). Find the empirical expected severity score per visit.",
      choices: [
        "2.50",
        "2.53",
        "2.35",
      ],
      correct: 1,
    },
    show: {
      prompt:
        "A microgrid records outage hours across 100 winter days: 0 hr (68 days), 1 hr (20 days), 2 hr (8 days), and 4 hr (4 days). Compute the empirical expected outage hours per winter day and forecast total outage hours across 50 comparable winter days.",
      choices: [
        "0.32 hr/day; forecast 16 hours across 50 winter days",
        "1.75 hr/day; forecast 87.5 hours across 50 winter days",
        "0.52 hr/day; forecast 26 hours across 50 winter days",
      ],
      correct: 2,
      rubric: {
        what: "constructing empirical probability distributions from observed frequency tables and using empirical expected values to estimate future averages",
        notYet:
          "Divides by the number of categories instead of total trials n, or forgets to multiply values by their relative frequencies.",
        partly:
          "Converts counts to relative frequencies accurately, yet slips when multiplying by zero-valued categories or scaling Ê(X) to a multi-day forecast.",
        yes: "Builds verified empirical probability distributions from observed frequencies, computes exact empirical expected values, and scales forecasts cleanly.",
      },
    },
  },

  "ccss.math.hss.md.b.5a": {
    materials:
      "net-payoff accounting sheets, gross-vs-net prize strips, raffle-pricing models, and calculators",
    teach:
      "Evaluating a chance game or raffle honestly requires tracking net payoff rather than gross prizes alone: subtract the entry fee from every possible gross payout—including winning tickets—or equivalently compute E(net payoff) = E(gross payout) − entry cost. A game is mathematically fair when E(net payoff) = 0, meaning neither player nor organizer holds a long-run financial edge. A negative net expectation signals a house edge (common in fundraising raffles and casinos), whereas a positive net expectation favors the player.",
    guided: {
      prompt:
        "A charity raffle sells 500 tickets at $4 each, offering one $600 grand prize and four $100 prizes. Compute a buyer's expected net payoff per ticket.",
      choices: [
        "+$2.00 per ticket (gross average without subtracting the $4 fee)",
        "−$1.00 per ticket (half the ticket cost lost on average)",
        "−$2.00 per ticket (gross $2.00 minus the $4.00 ticket fee)",
      ],
      correct: 2,
      hint: "Sum all prize money ($600 + 4 × $100 = $1,000), divide by 500 tickets for expected gross payout, then subtract the $4 ticket cost.",
    },
    practice: {
      prompt:
        "A carnival wheel costs $5 to spin and has 10 equal slots: one $20 slot, three $6 slots, and six $0 slots. What is the player's expected net payoff per spin?",
      choices: [
        "−$1.20 per spin",
        "+$3.80 per spin",
        "−$2.20 per spin",
      ],
      correct: 0,
    },
    sort: {
      prompt:
        "Calculate E(net) = E(gross) − entry cost to match each game setup to its exact expected net payoff per play.",
      pairs: [
        ["Cost $3; 1/6 chance of $18 gross, 5/6 of $0", "$0.00 (mathematically fair game)"],
        ["Cost $4; 1/4 chance of $12 gross, 3/4 of $0", "−$1.00 (favors organizer)"],
        ["Cost $2; 1/5 chance of $15 gross, 4/5 of $0", "+$1.00 (favors player)"],
        ["Cost $5; 1/4 chance of $14 gross, 3/4 of $0", "−$1.50 (favors organizer)"],
      ],
    },
    check: {
      prompt:
        "A student club charges $c to roll one fair six-sided die, paying $12 gross on a 6, $6 gross on a 4 or 5, and $0 on 1, 2, or 3. What entry price $c makes the game mathematically fair?",
      choices: [
        "$3.00",
        "$4.00",
        "$6.00",
      ],
      correct: 1,
    },
    reteach:
      "You can avoid the most common net-payoff mistake—forgetting to subtract the ticket cost from winning outcomes—by using either of two equivalent checks: (A) subtract the ticket cost from EVERY row right away (so a $20 prize on a $5 ticket becomes +$15 net, and a $0 loss becomes −$5 net), then sum net × P; or (B) compute E(gross payout) first and subtract the full ticket price once at the end. Both routes always produce the identical net expectation.",
    transfer: {
      setting: "In a student-union fundraiser",
      prompt:
        "Organizers sell all 400 raffle tickets at $5 each and award one $800 tablet plus five $80 gift cards. What is the expected net profit to the student union per ticket sold?",
      choices: [
        "+$3.00 per ticket",
        "+$1.00 per ticket",
        "+$2.00 per ticket",
      ],
      correct: 2,
    },
    show: {
      prompt:
        "A 10-card draw costs $6 per play: 2 gold cards pay $15 gross, 3 silver cards pay $6 gross, and 5 blank cards pay $0. Compute the player's expected net payoff and explain what happens if the $6 fee is deducted only on blank cards.",
      choices: [
        "−$1.20 net; deducting $6 only on blanks inflates the average to +$1.80 by omitting winners' fees",
        "+$4.80 net; deducting $6 on winning cards as well double-counts the original entry fee",
        "−$3.00 net; only blank cards represent an out-of-pocket loss because winners break even",
      ],
      correct: 0,
      rubric: {
        what: "computing expected net payoffs by accounting for entry costs and all possible outcomes, and solving for fair-game pricing",
        notYet:
          "Computes gross payout without subtracting the entry cost, or subtracts the entry cost only on losing outcomes.",
        partly:
          "Finds expected net payoff accurately on single-prize raffles, yet slips on multi-tier prizes or switching from player perspective to organizer profit.",
        yes: "Accounts cleanly for entry fees across every outcome, computes accurate expected net payoffs, and solves break-even fair pricing.",
      },
    },
  },

  "ccss.math.hss.md.b.5b": {
    materials:
      "strategy-comparison payoff matrices, decision-tree worksheets, warranty/insurance case cards, and calculators",
    teach:
      "When comparing two competing strategies under uncertainty—such as buying versus skipping an extended warranty, choosing between two research grants, or sizing daily bakery inventory—compute the expected payoff (or expected cost) of each strategy under the exact same stated probabilities. The strategy with the higher expected net payoff (or lower expected cost) wins on long-run average value. In high-stakes personal decisions, also examine worst-case exposure alongside expected value, since someone who cannot absorb a catastrophic loss may rationally pay a modest premium to eliminate extreme downside risk.",
    guided: {
      prompt:
        "A two-year laptop warranty costs $180 up front and covers a $750 motherboard repair that happens with probability 0.16. Under these assumptions, compare expected out-of-pocket costs for buying versus skipping the warranty.",
      choices: [
        "Skipping has lower expected cost ($120 vs. $180), saving $60 on average",
        "Buying has lower expected cost ($180 vs. $750), saving $570 on average",
        "Both strategies have the exact same expected cost of $150",
      ],
      correct: 0,
      hint: "Multiply the repair probability 0.16 by $750 to get the expected cost without a warranty, then compare that figure to the guaranteed $180 fee.",
    },
    practice: {
      prompt:
        "A concert promoter compares two venues under a 0.70 dry / 0.30 rain forecast: an open stadium yields +$40,000 profit if dry and −$10,000 loss if rain, while an indoor hall guarantees +$21,000 profit regardless of weather. Which venue gives the higher expected profit and by how much?",
      choices: [
        "Indoor hall by $6,000 ($21,000 vs. $15,000)",
        "Open stadium by $4,000 ($25,000 vs. $21,000)",
        "Open stadium by $7,000 ($28,000 vs. $21,000)",
      ],
      correct: 1,
    },
    sort: {
      prompt:
        "Compute both expected values under the stated assumptions and match each pair of strategies to the superior expected-value choice.",
      pairs: [
        ["Plan A: 0.50 of $600, 0.50 of $0 vs. Plan B: guaranteed $260", "Plan A (+$40 higher expected value)"],
        ["Bid A: 0.20 of $1,000 minus $150 vs. Bid B: 0.40 of $300 minus $50", "Bid B (+$20 higher expected net)"],
        ["Extended warranty $140 vs. 0.15 chance of $800 repair", "Skip warranty ($20 lower expected cost)"],
        ["Guess among 2 choices (+3 right, −1 wrong) vs. leave blank (0)", "Guess (+1.0 expected point gain)"],
      ],
    },
    check: {
      prompt:
        "On a four-choice exam, a right answer earns +4 points, an incorrect guess subtracts −1 point, and leaving a question blank scores 0. If a student eliminates 1 choice and guesses randomly among the remaining 3, compare expected score of guessing versus leaving blank.",
      choices: [
        "Leave blank: guessing averages −0.33 points per question",
        "Indifferent: guessing averages exactly 0.00 points per question",
        "Guess: guessing averages +0.67 points (+2/3), beating 0",
      ],
      correct: 2,
    },
    reteach:
      "Draw side-by-side decision branches—one fork for Strategy A and one fork for Strategy B—using the exact same weather, defect, or chance probabilities on both forks. Write the net dollar or point payoff at every branch tip, multiply each tip by its branch probability, and add tips within each strategy. Comparing two crisp numbers lets you separate math from guesswork before weighing risk tolerance.",
    transfer: {
      setting: "In a biotech R&D budget review",
      prompt:
        "A lab can fund only one proposal: Project Alpha costs $120,000 and has a 0.25 chance of winning an $800,000 grant ($0 otherwise); Project Beta costs $80,000 and has a 0.60 chance of winning a $300,000 grant ($0 otherwise). Which project has the higher expected net return and by how much?",
      choices: [
        "Project Beta by $20,000 (expected net +$100,000 vs. +$80,000)",
        "Project Alpha by $20,000 (expected net +$200,000 vs. +$180,000)",
        "Project Alpha by $500,000 because its top grant prize is $500,000 larger",
      ],
      correct: 0,
    },
    show: {
      prompt:
        "A bakery chooses between baking 60 croissants (busy day prob 0.65 yields $180 profit; slow day prob 0.35 yields $80 profit) or baking 40 croissants (guaranteed $120 profit). Compare both expected daily profits and identify the strategy that maximizes expected profit.",
      choices: [
        "Baking 40 croissants wins: $120 beats $117",
        "Baking 60 croissants wins: $145 expected profit beats $120 by $25 per day",
        "Both strategies tie at $130 expected profit per day",
      ],
      correct: 1,
      rubric: {
        what: "evaluating and comparing competing strategies using expected values under shared probability assumptions",
        notYet:
          "Picks whichever strategy has the highest maximum prize or lowest worst-case loss without calculating probability-weighted expected values.",
        partly:
          "Computes expected gross revenues accurately, yet forgets to subtract differing upfront costs or misapplies negative payoffs.",
        yes: "Calculates accurate expected net values for competing strategies under identical assumptions and compares both expected gain and risk cleanly.",
      },
    },
  },

  "ccss.math.hss.md.b.6": {
    materials:
      "random-digit tables, polyhedral dice sets, coin-sequence grids, and fairness-audit scorecards",
    teach:
      "A random decision procedure is mathematically fair when every eligible person or option receives the exact same probability 1/k. Common shortcuts silently introduce bias: summing two dice gives 7 six times as often as 2, and dividing digits 0–9 among 3 people leaves one person with 4 digits (40%) while others hold 3 (30%). To guarantee exact 1/k fairness with any random device, assign equal-sized blocks of equally likely outcomes to each candidate and use rejection sampling—ignoring any leftover outcomes and rerolling or redrawing until an assigned outcome appears.",
    guided: {
      prompt:
        "Four lab teams need an equal-chance tiebreaker using only one standard six-sided die. Which procedure gives every team an exact 1/4 chance of being chosen?",
      choices: [
        "Assign 1 to Team A, 2 to Team B, 3 or 4 to Team C, and 5 or 6 to Team D",
        "Assign 1, 2, 3, and 4 to Teams A, B, C, and D, and reroll on 5 or 6",
        "Roll twice, sum the faces, and split sums 2–12 into four consecutive groups",
      ],
      correct: 1,
      hint: "To make 4 teams equally likely on a 6-face die, give each team the same count of faces (1 face each) and discard the 2 leftover faces.",
    },
    practice: {
      prompt:
        "Three captains propose rolling two fair six-sided dice and summing the faces: Maya wins on {2, 3, 4, 5, 6}, Liam wins on {7}, and Noah wins on {8, 9, 10, 11, 12}. Evaluate whether this rule is fair.",
      choices: [
        "Fair, because 7 is the single most common sum while Maya and Noah split the sides",
        "Fair, because each captain controls a symmetric section of the possible sums 2–12",
        "Biased, because Maya and Noah each have 15/36 (5/12) while Liam has only 6/36 (1/6)",
      ],
      correct: 2,
    },
    sort: {
      prompt:
        "Evaluate each method for choosing 1 of 5 eligible teams and match it to its exact fairness verdict.",
      pairs: [
        ["Draw 1 of 5 identical folded slips from a mixed bowl", "Fair (each team has exact probability 1/5)"],
        ["Read one random digit 0–9, assigning two distinct digits per team", "Fair (each team has exact probability 2/10 = 1/5)"],
        ["Roll a 6-sided die: faces 1–4 pick Teams A–D, 5 or 6 picks Team E", "Biased (Team E has 2/6 while Teams A–D have 1/6)"],
        ["Flip 4 fair coins and assign total heads (0, 1, 2, 3, 4) to Teams A–E", "Biased (2 heads occurs 6/16 vs. 1/16 for 0 or 4 heads)"],
      ],
    },
    check: {
      prompt:
        "Using two-digit random numbers 00 through 99 (100 equally likely codes), a student council wants to select 1 of 6 clubs fairly with minimal wasted draws. What equal-block rejection plan works best?",
      choices: [
        "Assign 16 two-digit codes per club (00–15 through 80–95) and ignore 96–99",
        "Assign 17 codes to four clubs and 16 codes to two clubs so zero codes are ignored",
        "Assign single digits 1–6 to the clubs and assign 7, 8, 9, and 0 to smaller clubs",
      ],
      correct: 0,
    },
    reteach:
      "Check fairness in two quick steps: (1) verify that the underlying raw outcomes are genuinely equally likely (watch out for dice sums and total head counts, which are bell-shaped rather than flat!), and (2) verify that every eligible option owns the exact same count of those equally likely outcomes. Never 'fix' a remainder by giving leftover rolls to one person—always discard leftovers and repeat so conditional probabilities stay locked at exact 1/k.",
    transfer: {
      setting: "At an intramural chess tournament",
      prompt:
        "Five players want a fair 1/5 draw using only fair coins. How does flipping 3 coins create an exact equal-chance selection?",
      choices: [
        "Assign the 4 possible head totals (0, 1, 2, 3) to four players and re-flip for the fifth",
        "Assign 5 of the 8 equally likely 3-flip sequences, one per player, and re-flip the other 3",
        "Flip 3 coins and advance whichever player guessed closest to the realized head count",
      ],
      correct: 1,
    },
    show: {
      prompt:
        "Two committees compare plans to choose fairly among 3 teams using two fair coins: Plan X assigns HH to Team 1, TT to Team 2, and either HT or TH to Team 3; Plan Y assigns HH to Team 1, HT to Team 2, TH to Team 3, and re-flips on TT. Compute each team's probability under both plans and identify the fair method.",
      choices: [
        "Plan X gives (1/3, 1/3, 1/3) and is fair; Plan Y is biased because re-flipping TT distorts probabilities",
        "Both Plan X and Plan Y give every team 1/3 because each plan lists three outcomes",
        "Plan X is biased at (1/4, 1/4, 1/2), whereas Plan Y is fair at (1/3, 1/3, 1/3) by rejecting TT",
      ],
      correct: 2,
      rubric: {
        what: "designing and auditing equal-chance random decision methods using equiprobable blocks and rejection sampling",
        notYet:
          "Treats nonuniform outcomes like dice sums or head counts as equally likely, or assigns leftover outcomes to one participant.",
        partly:
          "Spots obvious unequal block sizes accurately, yet hesitates to design a rejection-sampling plan when the device size is not a multiple of k.",
        yes: "Audits outcome probabilities cleanly, detects nonuniform distributions, and constructs exact 1/k fair procedures via equal blocks and rejection sampling.",
      },
    },
  },

  "ccss.math.hss.md.b.7": {
    materials:
      "1,000-case natural-frequency screening grids, false-positive/false-negative payoff mats, decision-rule cards, and calculators",
    teach:
      "Real-world decision rules—medical screens, structural sensors, spam filters, and fraud detectors—trade off two distinct errors: a false positive (raising an alarm on a negative or safe case) and a false negative (missing a genuine positive case). Evaluating a rule requires computing conditional rates and expected consequences using a concrete natural-frequency table (such as 1,000 cases) so base rates are never overlooked. When a condition is rare, even a 95%-accurate test can generate more false positives than true positives—and selecting the best rule depends on which mistake carries the steeper real-world harm.",
    guided: {
      prompt:
        "A clinic screens 1,000 patients where 4% (40 patients) truly have a condition and 960 do not. The test detects 90% of true cases (36 true positives, 4 false negatives) and gives false positives on 5% of healthy patients (48 false positives, 912 true negatives). Given a positive screen, what is the probability the patient actually has the condition?",
      choices: [
        "90.0%, matching the test's detection rate on true cases",
        "3.6%, computed as 36 / 1,000",
        "About 42.9%, computed as 36 / (36 + 48) = 36 / 84",
      ],
      correct: 2,
      hint: "Restrict to all positive screens (36 true positives + 48 false positives = 84) and place the 36 true positives in the numerator.",
    },
    practice: {
      prompt:
        "Two hospital fire-sensor thresholds are tested across 1,000 trials (20 real fires, 980 safe rooms): Rule A detects 19 of 20 fires (1 missed fire) with 30 false alarms; Rule B detects 14 of 20 fires (6 missed fires) with 4 false alarms. Which rule aligns better with hospital safety and why?",
      choices: [
        "Rule A, because missing a real fire carries far higher danger than extra false alarms",
        "Rule B, because it produces fewer combined errors overall (10 total vs. 31 total)",
        "Rule B, because minimizing false alarms is always the top priority in safety tests",
      ],
      correct: 0,
    },
    sort: {
      prompt:
        "An email filter evaluates 1,000 messages (200 spam, 800 legitimate), blocking 180 spam messages and 16 legitimate messages. Match each fraction to its exact decision-rule metric.",
      pairs: [
        ["180 / 200 = 90%", "True positive rate (sensitivity on spam)"],
        ["20 / 200 = 10%", "False negative rate (missed spam)"],
        ["16 / 800 = 2%", "False positive rate (blocked legitimate mail)"],
        ["180 / 196 ≈ 91.8%", "Positive predictive value P(spam | blocked)"],
      ],
    },
    check: {
      prompt:
        "An ultrasonic bridge sensor detects 95% of real beam cracks and triggers false alarms on 10% of intact beams. Out of 500 beams inspected, 20 actually have cracks and 480 are intact. How many total alarms sound, and how many of those alarms are false?",
      choices: [
        "29 total alarms, of which 10 are false alarms",
        "67 total alarms, of which 48 are false alarms",
        "50 total alarms, of which 5 are false alarms",
      ],
      correct: 1,
    },
    reteach:
      "Never compute screening probabilities in your head from abstract percentages—immediately build a 2×2 count table starting with a round population like 1,000 cases! Split the total into truly positive vs. truly negative using the base rate first; then split each group into 'flagged' vs. 'cleared' using sensitivity and false-positive rate. Once all four interior boxes hold concrete integers, both error rates, positive predictive value, and expected dollar costs become crystal-clear arithmetic.",
    transfer: {
      setting: "In a warehouse quality-control audit",
      prompt:
        "Out of 1,000 electronics pallets, 50 are damaged (missed damage costs $200) and 950 are intact (false-flag reinspection costs $15). Rule X misses 10% of damaged pallets (5) and false-flags 4% of intact pallets (38); Rule Y misses 30% of damaged pallets (15) and false-flags 2% of intact pallets (19). Which rule yields the lower total expected error cost?",
      choices: [
        "Rule Y ($1,570 total error cost vs. $3,285 for Rule X)",
        "Rule Y ($285 false-flag cost vs. $570 for Rule X)",
        "Rule X ($1,570 total error cost vs. $3,285 for Rule Y)",
      ],
      correct: 2,
    },
    show: {
      prompt:
        "A rare-disease screen tests 2,000 adults where 1% (20 adults) have the condition and 1,980 do not. Sensitivity is 95% (19 true positives, 1 false negative) and the false-positive rate is 10% (198 false positives, 1,782 true negatives). Compute P(condition | positive screen) and explain its practical implication.",
      choices: [
        "19 / 217 (about 8.8%); most positive screens are false positives, so follow-up confirmation is needed",
        "19 / 20 (95.0%); a positive screen nearly guarantees the adult has the condition without follow-up",
        "198 / 2,000 (9.9%); the screen performs poorly and detects fewer than 10% of affected patients",
      ],
      correct: 0,
      rubric: {
        what: "analyzing screening and decision rules using natural-frequency tables, conditional error rates, base rates, and expected error costs",
        notYet:
          "Equates sensitivity with positive predictive value, ignores low base rates, or compares decision rules by total error count without weighing error severity.",
        partly:
          "Populates natural-frequency counts accurately, yet confuses false-positive rate with P(healthy | positive) or omits expected-cost comparisons.",
        yes: "Constructs accurate natural-frequency tables, computes posterior probabilities and error rates cleanly, and selects decision rules aligned to stated goals and costs.",
      },
    },
  },
};

