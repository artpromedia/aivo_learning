/**
 * Wave 3 authored skill lessons — Math Grade 6 (42 skills).
 *
 * Compiled into `math-g6-lessons-fall-2026.ts` by
 * `scripts/curriculum/k12-9-wave3-lesson-packs.mjs`.
 */
export const lessons = {
  // =========================================================================
  // EXPRESSIONS AND EQUATIONS (11 skills)
  // =========================================================================

  "ccss.math.6.ee.a.1": {
    materials:
      "exponent factor-tree cards, base-and-power reference mat, dry-erase board, and order-of-operations strips",
    teach:
      "A whole-number exponent tells how many times to multiply the base by itself—never multiply the base by the exponent. For example, 2^4 means 2 × 2 × 2 × 2 = 16, whereas 2 × 4 is only 8. In a multi-step numerical expression, evaluate anything inside parentheses first, then compute powers, then multiply or divide from left to right, and finally add or subtract from left to right. In 5 + 3 × 2^3, compute 2^3 = 8 first, then multiply 3 × 8 = 24, and finish with 5 + 24 = 29.",
    guided: {
      prompt:
        "Evaluate the numerical expression 4^3 + 6 by expanding the exponent before adding.",
      choices: ["70", "18", "22"],
      correct: 0,
      hint: "Write 4^3 as 4 × 4 × 4 first, find that product, and then add 6.",
    },
    practice: {
      prompt:
        "Follow the order of operations to find the exact value of 12 + 2 × 3^3.",
      choices: ["30", "66", "228"],
      correct: 1,
    },
    sort: {
      prompt:
        "Match each exponential expression on the left to its exact numerical value on the right.",
      pairs: [
        ["2^5", "32"],
        ["5^2", "25"],
        ["3^4", "81"],
        ["10^3", "1,000"],
      ],
    },
    check: {
      prompt:
        "Evaluate (6 - 2)^2 + 5^2 by simplifying inside the parentheses before computing each square.",
      choices: ["18", "57", "41"],
      correct: 2,
    },
    reteach:
      "Think of an exponent as a compact shipping label for repeated multiplication: the bottom number (the base) is the factor being copied, and the raised number (the exponent) counts how many copies sit between multiplication signs. Writing out 3^4 = 3 × 3 × 3 × 3 in a full row before multiplying prevents the slip of doing 3 × 4. Once every power is turned into a plain number, standard multiplication and addition rules finish the calculation.",
    transfer: {
      setting: "In a biology lab",
      prompt:
        "A bacterial culture starts with 1 cell and triples every hour, giving 3^5 cells after 5 hours. How many cells are in the culture after 5 hours?",
      choices: ["243 cells", "125 cells", "15 cells"],
      correct: 0,
    },
    show: {
      prompt:
        "Calculate the value of 100 - 4 × 2^4, applying exponents before multiplication and subtraction.",
      choices: ["68", "36", "84"],
      correct: 1,
      rubric: {
        what: "writing and evaluating numerical expressions with whole-number exponents",
        notYet:
          "Multiplies the base directly by the exponent or performs addition and subtraction before computing powers.",
        partly:
          "Evaluates standalone powers accurately, yet slips on order of operations when exponents combine with multiplication or parentheses.",
        yes: "Expands whole-number exponents accurately and evaluates multi-step numerical expressions in the correct order of operations.",
      },
    },
  },

  "ccss.math.6.ee.a.2a": {
    materials:
      "phrase-to-expression matching strips, operation cue cards, variable tiles, and dry-erase boards",
    teach:
      "Algebraic expressions translate written operations into compact symbols using numbers, operation signs, and variables. Order matters closely for subtraction and division: '7 less than n' starts with n and subtracts 7, written n - 7, not 7 - n, and 'the quotient of m and 4' means m / 4. When a multiplier applies to an entire sum or difference, parentheses keep that chunk together—so 'twice the sum of x and 5' is written 2(x + 5) rather than 2x + 5.",
    guided: {
      prompt:
        "Which algebraic expression represents the phrase '9 less than four times a number n'?",
      choices: ["9 - 4n", "4n - 9", "4(n - 9)"],
      correct: 1,
      hint: "Build 'four times a number n' first, then subtract 9 from that result.",
    },
    practice: {
      prompt:
        "Write an algebraic expression for 'three times the sum of p and 8'.",
      choices: ["3p + 8", "p + 24", "3(p + 8)"],
      correct: 2,
    },
    sort: {
      prompt:
        "Match each written description to the algebraic expression that preserves its exact operation order.",
      pairs: [
        ["Five less than double a number y", "2y - 5"],
        ["Five minus double a number y", "5 - 2y"],
        ["Double the difference of y and 5", "2(y - 5)"],
        ["Half of the sum of y and 5", "(y + 5) / 2"],
      ],
    },
    check: {
      prompt:
        "Which expression translates 'the quotient of a number w and 6, increased by 11'?",
      choices: ["w / 6 + 11", "(w + 11) / 6", "6 / w + 11"],
      correct: 0,
    },
    reteach:
      "Read a verbal phrase by testing it with a concrete number like 10 before putting the variable back in. For '9 less than four times a number', test 10: four times 10 is 40, and 9 less than 40 is 40 - 9 = 31. Now swap 10 back out for n to see 4n - 9 clearly. Whenever a phrase says 'times the sum' or 'times the difference', wrap that sum or difference in parentheses so the multiplier reaches every piece inside.",
    transfer: {
      setting: "At the school store",
      prompt:
        "Notebooks cost $3 each and a binder costs $7. Which expression models the dollar cost of b notebooks plus one binder, and what is the cost when b = 4?",
      choices: [
        "7b + 3, which equals 31",
        "3b + 7, which equals 19",
        "3(b + 7), which equals 33",
      ],
      correct: 1,
    },
    show: {
      prompt:
        "Translate 'twelve fewer than the quotient of k and 5' into an algebraic expression.",
      choices: ["12 - k / 5", "(k - 12) / 5", "k / 5 - 12"],
      correct: 2,
      rubric: {
        what: "translating verbal descriptions into algebraic expressions with variables",
        notYet:
          "Writes subtraction or division terms in the order words appear instead of matching the mathematical structure, or omits needed parentheses.",
        partly:
          "Translates single-operation phrases accurately, yet needs a cue on 'less than' order or grouped sums and differences.",
        yes: "Writes accurate variable expressions for single- and multi-operation verbal descriptions, preserving subtraction order and grouping.",
      },
    },
  },

  "ccss.math.6.ee.a.2b": {
    materials:
      "color-coded expression anatomy cards, bracket highlighters, vocabulary anchor chart, and dry-erase strips",
    teach:
      "Mathematicians describe the architecture of an expression with precise terms: terms are pieces separated by addition or subtraction outside parentheses, factors are quantities multiplied together, a coefficient is the numerical multiplier on a variable (and a lone variable like x has an understood coefficient of 1), and a constant has no variable. You can also zoom out and treat a grouped chunk as a single entity. In 7m + 3(m + 2) + 9, there are 3 terms—7m, 3(m + 2), and 9—and inside 3(m + 2), the number 3 and the sum (m + 2) act as two factors.",
    guided: {
      prompt:
        "In the expression 8y + 5(y + 1) + 4, which part is the numerical coefficient of the term 8y?",
      choices: ["The letter y", "The number 4", "The number 8"],
      correct: 2,
      hint: "Look for the number directly multiplying the variable y in that first term.",
    },
    practice: {
      prompt:
        "View the expression 6(n + 3) as a product of two factors. What are those two factors?",
      choices: [
        "6 and (n + 3)",
        "6n and 3",
        "6, n, and 3 added together",
      ],
      correct: 0,
    },
    sort: {
      prompt:
        "Match each named part of the expression 9x + 4(x + 2) + 7 to its exact mathematical label.",
      pairs: [
        ["9 in 9x", "Coefficient"],
        ["The standalone 7", "Constant term"],
        ["(x + 2) inside 4(x + 2)", "Sum acting as one factor"],
        ["9x, 4(x + 2), and 7", "Three terms of the expression"],
      ],
    },
    check: {
      prompt:
        "When 2(a + 5) is viewed as a single entity, how many terms are in the expression 11a + 2(a + 5) + 6b + 3?",
      choices: ["3 terms", "4 terms", "5 terms"],
      correct: 1,
    },
    reteach:
      "Draw vertical dividers only at plus or minus signs that sit OUTSIDE parentheses. Everything between two dividers forms one term—even a boxed package like 4(x + 2). Inside a package, check the operation joining pieces: multiplication links factors, while addition links addends inside a sum. Finally, whenever you see a bare letter like x, lightly write a 1 in front (1x) so its coefficient stays visible.",
    transfer: {
      setting: "Reviewing a shipping formula",
      prompt:
        "A warehouse calculates package fees in dollars with 12 + 4(w + 2), where w is weight in pounds. What role does (w + 2) play inside the term 4(w + 2)?",
      choices: [
        "It is the constant term of the entire formula",
        "It is the numerical coefficient multiplying 4",
        "It is a sum of two terms acting as a single factor multiplied by 4",
      ],
      correct: 2,
    },
    show: {
      prompt:
        "Inspect the expression 15 + x + 6(y + 4). What is the coefficient of x, and how many terms does the full expression contain?",
      choices: [
        "Coefficient 1, with 3 terms in total",
        "Coefficient 0, with 4 terms in total",
        "Coefficient 15, with 3 terms in total",
      ],
      correct: 0,
      rubric: {
        what: "identifying terms, factors, coefficients, constants, and grouped entities in expressions",
        notYet:
          "Confuses coefficients with constants or counts pieces inside parentheses as separate top-level terms.",
        partly:
          "Names coefficients and constants on simple terms, yet needs support treating a parenthesized sum as a single factor.",
        yes: "Accurately names terms, factors, coefficients (including 1), constants, and grouped expressions acting as single entities.",
      },
    },
  },

  "ccss.math.6.ee.a.2c": {
    materials:
      "substitution pocket cards, formula reference sheet (V = s^3, S = 6s^2, F = 1.8C + 32), and dry-erase boards",
    teach:
      "Evaluating an algebraic expression or formula means replacing each variable with its given numerical value and computing carefully in the order of operations. Always place parentheses around substituted values so exponents and multiplication stay clear. For the surface area of a cube, S = 6s^2, when s = 4 inches, square the edge length first (4^2 = 16) and then multiply by 6 (6 × 16 = 96 square inches)—multiplying 6 × 4 first would wrongly square the 6 as well.",
    guided: {
      prompt:
        "Substitute x = 5 into the expression 3x^2 - 7 and evaluate using the order of operations.",
      choices: ["68", "23", "218"],
      correct: 0,
      hint: "Compute 5^2 first, multiply that result by 3, and then subtract 7.",
    },
    practice: {
      prompt:
        "The volume of a cube is given by V = s^3. Find the volume when the side length is s = 1/2 meter.",
      choices: [
        "3/2 cubic meters",
        "1/8 cubic meter",
        "1/6 cubic meter",
      ],
      correct: 1,
    },
    sort: {
      prompt:
        "Substitute a = 4 and b = 3 into each expression and match it to its evaluated result.",
      pairs: [
        ["2a + b^2", "Equals 17"],
        ["(a + b)^2", "Equals 49"],
        ["a^2 - 2b", "Equals 10"],
        ["(3a) / b", "Equals 4"],
      ],
    },
    check: {
      prompt:
        "Use the temperature formula F = 1.8C + 32 to find the Fahrenheit temperature when C = 25°C.",
      choices: ["57°F", "102.6°F", "77°F"],
      correct: 2,
    },
    reteach:
      "Rewrite the expression as a fill-in-the-blank template by turning every letter into empty parentheses—so 3x^2 - 7 becomes 3( )^2 - 7. Drop the given number inside the blank, making 3(5)^2 - 7. Reading the template aloud reminds you that the exponent sits directly on the 5, not on the 3, so you square first, multiply second, and subtract last.",
    transfer: {
      setting: "At an equipment storage room",
      prompt:
        "A cubic supply crate has surface area S = 6s^2. What is the surface area of a crate whose edge length is s = 3.5 feet?",
      choices: [
        "73.5 square feet",
        "42 square feet",
        "441 square feet",
      ],
      correct: 0,
    },
    show: {
      prompt:
        "Evaluate 4(m + 2)^2 - 10 when m = 3 by simplifying inside parentheses, applying the exponent, multiplying, and subtracting.",
      choices: ["30", "90", "390"],
      correct: 1,
      rubric: {
        what: "substituting values into algebraic expressions and formulas and evaluating with order of operations",
        notYet:
          "Multiplies a coefficient before applying an exponent or substitutes values without keeping multiplication intact.",
        partly:
          "Substitutes whole numbers into linear expressions accurately, yet makes order-of-operations slips with exponents, decimals, or fractions.",
        yes: "Substitutes whole-number, fraction, and decimal values accurately and evaluates expressions and formulas in proper operation order.",
      },
    },
  },

  "ccss.math.6.ee.a.3": {
    materials:
      "algebra tiles, area-model rectangle mats, distributive property arrow cards, and dry-erase boards",
    teach:
      "Properties of operations let you rewrite an expression in an equivalent form without changing its value. The distributive property works in both directions: expanding multiplies an outside factor across every term inside parentheses, such as 3(2 + x) = 6 + 3x, while factoring pulls a common factor out of every term, such as 24x + 18y = 6(4x + 3y). Combining like terms gathers terms with the same variable part—for instance, y + y + y = 3y—while leaving constants separate from variable terms.",
    guided: {
      prompt:
        "Use the distributive property to write an equivalent expanded expression for 5(3x + 4).",
      choices: ["15x + 4", "15x + 20", "8x + 9"],
      correct: 1,
      hint: "Multiply 5 by 3x and also multiply 5 by 4, then keep the plus sign between the two products.",
    },
    practice: {
      prompt:
        "Factor 24y + 18 using the greatest common factor 6 and the distributive property.",
      choices: ["6(4y + 18)", "6(18y + 12)", "6(4y + 3)"],
      correct: 2,
    },
    sort: {
      prompt:
        "Match each original algebraic expression to the equivalent form built with properties of operations.",
      pairs: [
        ["4(2k + 3)", "8k + 12"],
        ["k + k + k + 5", "3k + 5"],
        ["15k + 10", "5(3k + 2)"],
        ["6k + 2k + 9", "8k + 9"],
      ],
    },
    check: {
      prompt:
        "Expand and combine like terms to write an equivalent expression for 2(4m + 3) + 5m.",
      choices: ["13m + 6", "13m + 3", "19m"],
      correct: 0,
    },
    reteach:
      "Draw a split rectangle whose height is the outside factor and whose top edge is split into the inside terms: for 5(3x + 4), the height is 5 and the two top widths are 3x and 4. The left box has area 5 × 3x = 15x, and the right box has area 5 × 4 = 20, making 15x + 20 impossible to miss. When combining like terms afterward, think of variable terms like 13m and plain constants like 6 as different denominations that stay in separate columns.",
    transfer: {
      setting: "Ordering team uniforms",
      prompt:
        "Each of 11 soccer players receives a jersey costing j dollars and socks totaling $8, giving total cost 11(j + 8). Which expanded expression represents the same total cost?",
      choices: ["11j + 8", "11j + 88", "19j"],
      correct: 1,
    },
    show: {
      prompt:
        "Apply the distributive property in reverse to factor 36p + 27q using the greatest common factor.",
      choices: ["9(4p + 27q)", "3(12p + 24q)", "9(4p + 3q)"],
      correct: 2,
      rubric: {
        what: "rewriting expressions into equivalent forms with distributive, commutative, and associative properties",
        notYet:
          "Distributes only to the first term inside parentheses or adds variable terms and constants together.",
        partly:
          "Expands simple products accurately, yet needs prompting when factoring out a GCF or simplifying multi-term expressions.",
        yes: "Applies the distributive property forward and backward and combines like terms accurately to generate equivalent expressions.",
      },
    },
  },

  "ccss.math.6.ee.a.4": {
    materials:
      "two-column substitution test charts, algebra tiles, equivalence comparison cards, and dry-erase boards",
    teach:
      "Two expressions are equivalent if and only if they name the same number for EVERY value substituted for the variable. Agreeing on one lucky number is never enough: for example, 2n and n^2 both equal 4 when n = 2, yet at n = 3 they give 6 and 9, proving they are not equivalent. To prove equivalence, rewrite one expression into the other using operation properties—like showing y + y + y = 3y—and confirm with multiple test values including 0 or fractions.",
    guided: {
      prompt:
        "When x = 3, both 2x + 4 and 2(x + 2) equal 10, and distributing 2(x + 2) produces 2x + 4. Are these two expressions equivalent?",
      choices: [
        "No, because 2(x + 2) contains parentheses and 2x + 4 does not",
        "Only when x is an even whole number",
        "Yes, because they name the same value for every number x",
      ],
      correct: 2,
      hint: "Check whether the distributive property turns one expression into the other for every possible value of x.",
    },
    practice: {
      prompt:
        "A classmate argues that 2n and n^2 are equivalent because both equal 4 when n = 2. Test n = 5 to decide whether the claim holds.",
      choices: [
        "Not equivalent, because at n = 5, 2n equals 10 while n^2 equals 25",
        "Equivalent, because agreeing at n = 2 guarantees agreement for every value",
        "Not equivalent, because 2n is always larger than n^2 for every number n",
      ],
      correct: 0,
    },
    sort: {
      prompt:
        "Sort each pair of algebraic expressions by whether they are always equivalent or not equivalent.",
      pairs: [
        ["3(c + 4) and 3c + 12", "Always equivalent"],
        ["c + c + c + c and 4c", "Always equivalent"],
        ["3(c + 4) and 3c + 4", "Not equivalent"],
        ["c + 6 and 6c", "Not equivalent"],
      ],
    },
    check: {
      prompt:
        "Which expression always gives the exact same output as 5(t + 2) - t for every value of t?",
      choices: ["4t + 2", "4t + 10", "5t + 1"],
      correct: 1,
    },
    reteach:
      "Think of two expressions as twin vending machines that take any input number x and dispense an output. If even ONE input produces two different outputs—a single counterexample—the machines are not equivalent. When the machines always match, algebraic properties like distributing and collecting like terms explain why: rearranging the parts inside the machine never changes what comes out.",
    transfer: {
      setting: "Comparing catering bids",
      prompt:
        "Caterer A calculates salad bowls for g guest tables as 2(g + 3) + g, while Caterer B uses 3g + 6. Do both formulas always order the same number of bowls?",
      choices: [
        "No, Caterer A always orders 3 fewer bowls than Caterer B",
        "Only when there are exactly 6 guest tables at the event",
        "Yes, because 2(g + 3) + g simplifies to 3g + 6 for any g",
      ],
      correct: 2,
    },
    show: {
      prompt:
        "Which pair of expressions is NOT equivalent across all values of k?",
      choices: [
        "4(k + 5) and 4k + 5",
        "7k - 2k and 5k",
        "2(3k + 6) and 6k + 12",
      ],
      correct: 0,
      rubric: {
        what: "determining whether two algebraic expressions are equivalent for all values of the variable",
        notYet:
          "Judges equivalence by surface appearance or concludes equivalence from a single agreeing test value.",
        partly:
          "Identifies clear counterexamples on simple pairs, yet needs prompting to verify equivalence with algebraic properties.",
        yes: "Uses both operation properties and counterexample substitution accurately to determine whether two expressions always agree.",
      },
    },
  },

  "ccss.math.6.ee.b.5.inequalities": {
    materials:
      "replacement-set substitution tables, inequality symbol cards (<, >, <=, >=), and dry-erase number lines",
    teach:
      "Solving an equation or inequality from a given set means asking a clear question: which numbers from the set make the statement true when substituted for the variable? Replace the variable with one candidate at a time, simplify the arithmetic, and check the comparison sign. Pay close attention to strict inequalities (< and >) versus inclusive ones (<= and >=): in 2x > 10, substituting x = 5 produces 10 > 10, which is false, whereas in 2x >= 10, x = 5 produces 10 >= 10, which is true.",
    guided: {
      prompt:
        "Test each number from the set {3, 5, 7, 9} in the inequality 2x > 10. Which values make the statement true?",
      choices: ["7 and 9", "5, 7, and 9", "3 and 5"],
      correct: 0,
      hint: "Substitute each number for x and remember that 10 > 10 is false because 10 is not strictly greater than 10.",
    },
    practice: {
      prompt:
        "Which values from the replacement set {2, 4, 6, 8} satisfy the inequality x + 7 <= 13?",
      choices: ["2 and 4 only", "2, 4, and 6", "6 and 8"],
      correct: 1,
    },
    sort: {
      prompt:
        "Substitute each candidate value into 3n - 4 < 11 and sort whether it makes the inequality true or false.",
      pairs: [
        ["n = 2 (gives 2 < 11)", "Makes the inequality true"],
        ["n = 4 (gives 8 < 11)", "Makes the inequality true"],
        ["n = 5 (gives 11 < 11)", "Makes the inequality false"],
        ["n = 7 (gives 17 < 11)", "Makes the inequality false"],
      ],
    },
    check: {
      prompt:
        "Which single value from the set {4, 6, 8, 12} makes the equation 48 / m = 6 true?",
      choices: ["m = 4", "m = 6", "m = 8"],
      correct: 2,
    },
    reteach:
      "Build a three-column check table with headers Value, Substituted Statement, and True or False. Checking every number in the set one row at a time slows down rushed guesses and makes boundary cases stand out. Whenever both sides come out equal, glance straight at the symbol: an underline under <= or >= means 'equal counts as true,' while a plain < or > means 'equal does not count.'",
    transfer: {
      setting: "At a theme-park height check",
      prompt:
        "A coaster requires rider height h >= 54 inches. From four friends whose heights in inches are {51, 53.5, 54, 58}, which heights meet the requirement?",
      choices: ["54 and 58", "58 only", "51 and 53.5"],
      correct: 0,
    },
    show: {
      prompt:
        "Test the replacement set {2, 4, 5, 7} in the inequality 4k + 2 >= 18. Which values belong to the solution subset?",
      choices: ["5 and 7 only", "4, 5, and 7", "2 and 4 only"],
      correct: 1,
      rubric: {
        what: "using substitution to determine which values from a given set make an equation or inequality true",
        notYet:
          "Guesses values without substituting or treats strict (<, >) and inclusive (<=, >=) boundary values identically.",
        partly:
          "Evaluates substitutions accurately for interior values, yet misses whether the exact boundary value satisfies the symbol.",
        yes: "Systematically substitutes every value from a set and accurately separates true solutions from false ones, including boundary values.",
      },
    },
  },

  "ccss.math.6.ee.b.6": {
    materials:
      "real-world scenario cards, variable-definition templates, bar models, and dry-erase boards",
    teach:
      "Writing an algebraic expression for a real-world problem starts by naming what your variable represents—including its unit—so every reader knows what the letter stands for. A variable may represent one specific unknown number you plan to find later, or any number in a range of possible quantities. If a print shop charges a $15 setup fee plus $0.50 per poster, defining p as the number of posters printed lets 15 + 0.50p represent the dollar cost for any order size.",
    guided: {
      prompt:
        "A music service charges $9 per month plus a one-time $6 activation fee. Letting m stand for the number of months subscribed, which expression gives the total cost in dollars?",
      choices: ["6m + 9", "9m + 6", "15m"],
      correct: 1,
      hint: "Multiply the monthly rate $9 by the number of months m, then add the single $6 fee once.",
    },
    practice: {
      prompt:
        "A theater row has 24 seats, and r of those seats are already reserved. Which expression represents the number of unreserved seats left in that row?",
      choices: ["r - 24", "24 + r", "24 - r"],
      correct: 2,
    },
    sort: {
      prompt:
        "Match each real-world scenario to the variable expression that models the described quantity.",
      pairs: [
        ["Split $120 equally among p volunteers", "120 / p"],
        ["Buy d day passes at $18 each", "18d"],
        ["Start with 45 liters and drain w liters", "45 - w"],
        ["Save $25 now plus t dollars next week", "25 + t"],
      ],
    },
    check: {
      prompt:
        "A cyclist rides d miles in the morning, twice as far in the afternoon, and 3 extra miles to cool down. Which simplified expression gives the day's total miles?",
      choices: ["3d + 3", "2d + 3", "d + 5"],
      correct: 0,
    },
    reteach:
      "Ask two sorting questions before writing a single symbol: 'What number stays fixed no matter what?' and 'What number repeats for every item, hour, or person?' The fixed number stands alone as a constant, while the repeating rate multiplies the variable. Sketching a quick bar model with labeled pieces helps verify whether you should add, subtract, multiply, or divide.",
    transfer: {
      setting: "Budgeting a school dance",
      prompt:
        "Hiring a DJ costs a flat $240, and dance tickets sell for $8 each. Letting t stand for any number of tickets sold, which expression shows the net dollars left after paying the DJ?",
      choices: ["240 - 8t", "8t - 240", "248t"],
      correct: 1,
    },
    show: {
      prompt:
        "A repair technician charges $45 for a house visit plus $65 for each hour of work. Which variable definition and expression accurately model the total bill in dollars?",
      choices: [
        "h = total dollars; 45h + 65",
        "h = house visits; 110h",
        "h = hours of work; 45 + 65h",
      ],
      correct: 2,
      rubric: {
        what: "defining variables and writing expressions to model real-world and mathematical situations",
        notYet:
          "Attaches the variable to the fixed constant instead of the repeating rate or leaves the variable's meaning undefined.",
        partly:
          "Writes a matching expression for straightforward stories, yet needs support defining units or handling subtraction order.",
        yes: "Defines the variable clearly with units and constructs an accurate algebraic expression reflecting the problem's structure.",
      },
    },
  },

  "ccss.math.6.ee.b.7": {
    materials:
      "pan-balance equation mats, fraction bars, decimal strips, and inverse-operation cue cards",
    teach:
      "One-step equations of the form x + p = q and px = q behave like a balanced scale: whatever operation you perform on one side, you must perform on the other to keep both sides equal. Undo addition with subtraction—for x + 3.7 = 11.2, subtract 3.7 from both sides to get x = 7.5. Undo multiplication with division or by multiplying by the reciprocal—for (2/3)n = 10, multiply both sides by 3/2 to find n = 15, then check by plugging 15 back into (2/3)(15) = 10.",
    guided: {
      prompt:
        "Solve the one-step decimal equation x + 4.8 = 12.5 for x.",
      choices: ["17.3", "8.3", "7.7"],
      correct: 2,
      hint: "Subtract 4.8 from both sides, aligning the decimal points carefully, and check by adding 4.8 back.",
    },
    practice: {
      prompt:
        "Find the value of k that makes the equation 3.5k = 21 true.",
      choices: ["k = 6", "k = 17.5", "k = 73.5"],
      correct: 0,
    },
    sort: {
      prompt:
        "Match each one-step equation to the exact nonnegative rational solution that balances both sides.",
      pairs: [
        ["x + 14 = 31", "x = 17"],
        ["8x = 72", "x = 9"],
        ["x + 3/4 = 2", "x = 5/4"],
        ["(3/5)x = 12", "x = 20"],
      ],
    },
    check: {
      prompt:
        "An empty backpack weighs 1.6 kg. Loaded with textbooks, its total weight is 5.35 kg. Which equation and solution give the textbook weight b?",
      choices: [
        "b - 1.6 = 5.35; b = 6.95 kg",
        "b + 1.6 = 5.35; b = 3.75 kg",
        "1.6b = 5.35; b = 3.34 kg",
      ],
      correct: 1,
    },
    reteach:
      "Look at what operation is currently attached to the variable, then choose the exact opposite to clear it away: addition clears with subtraction, and multiplication clears with division. When a fraction multiplies the variable—as in (3/4)m = 9—remember that dividing by 3/4 is the same as multiplying by its reciprocal 4/3. Always finish with a five-second substitution check so arithmetic slips get caught immediately.",
    transfer: {
      setting: "In a ceramics studio",
      prompt:
        "Each handmade mug uses 3/4 pound of clay, and a potter used 9 pounds of clay in total. Solve (3/4)m = 9 to find how many mugs m were shaped.",
      choices: ["6.75 mugs", "9.75 mugs", "12 mugs"],
      correct: 2,
    },
    show: {
      prompt:
        "Six identical science lab kits cost $117 in all. Which equation and solution give the cost c of a single lab kit?",
      choices: [
        "6c = 117; c = $19.50",
        "c + 6 = 117; c = $111.00",
        "6c = 117; c = $18.50",
      ],
      correct: 0,
      rubric: {
        what: "writing and solving one-step equations of the forms x + p = q and px = q",
        notYet:
          "Applies the same operation shown in the equation instead of its inverse, or sets up an operation that disagrees with the context.",
        partly:
          "Solves whole-number one-step equations accurately, yet needs support with decimal alignment or fractional coefficients.",
        yes: "Writes accurate one-step equations for real-world contexts and solves them with inverse operations across whole numbers, decimals, and fractions.",
      },
    },
  },

  "ccss.math.6.ee.b.8": {
    materials:
      "laminated integer number lines, open-circle and closed-dot counters, directional shading arrows, and constraint cards",
    teach:
      "Real-world boundaries—such as 'under 12 tons' or 'at least 15 participants'—translate into inequalities like x < c, x > c, x <= c, or x >= c. Unlike a one-step equation with one solution, an inequality like x > 4 has infinitely many solutions, including decimals and fractions such as 4.1, 4.75, and 50. On a number line, place an open circle at the boundary for strict symbols (< or >) to show the boundary is excluded, or a closed dot for inclusive symbols (<= or >=), then shade the arrow covering every true value.",
    guided: {
      prompt:
        "A bridge notice states that vehicles must weigh less than 12 tons. Letting w stand for vehicle weight in tons, how do you write and graph this limit?",
      choices: [
        "w < 12, with an open circle at 12 shaded to the left",
        "w <= 12, with a closed dot at 12 shaded to the left",
        "w > 12, with an open circle at 12 shaded to the right",
      ],
      correct: 0,
      hint: "The words 'less than' exclude 12 itself, so choose an open circle and shade toward smaller numbers.",
    },
    practice: {
      prompt:
        "A robotics room must stay warmer than 18°C, modeled by t > 18. Which statement accurately describes the solutions of t > 18?",
      choices: [
        "Only whole numbers 19, 20, 21, and higher are solutions",
        "Infinitely many numbers greater than 18, including 18.2 and 19.5, are solutions",
        "The boundary value 18 is the smallest number included in the solution set",
      ],
      correct: 1,
    },
    sort: {
      prompt:
        "Match each real-world attendance rule to the number-line graph showing all matching values.",
      pairs: [
        ["More than 15 attendees (a > 15)", "Open circle at 15, shade right"],
        ["At least 15 attendees (a >= 15)", "Closed dot at 15, shade right"],
        ["Fewer than 15 attendees (a < 15)", "Open circle at 15, shade left"],
        ["At most 15 attendees (a <= 15)", "Closed dot at 15, shade left"],
      ],
    },
    check: {
      prompt:
        "A number line shows a closed dot at -3 with a bold shaded arrow pointing to the right. Which inequality matches this graph?",
      choices: ["x > -3", "x <= -3", "x >= -3"],
      correct: 2,
    },
    reteach:
      "Break every inequality graph into two separate checks: boundary and direction. First, ask 'Does the boundary number itself satisfy the wording?' If yes ('at least', 'at most', 'or equal to'), fill the circle in solid; if no ('more than', 'fewer than', 'above', 'below'), leave it hollow. Second, test a nearby number like 0 or one unit past the boundary—whichever side tests true gets the shaded arrow.",
    transfer: {
      setting: "Setting a drone altitude limit",
      prompt:
        "Safety rules permit hobby drones to fly at an altitude a of at most 400 feet. Which inequality and number-line graph represent all allowed altitudes?",
      choices: [
        "a <= 400, closed dot at 400 shaded left",
        "a < 400, open circle at 400 shaded left",
        "a >= 400, closed dot at 400 shaded right",
      ],
      correct: 0,
    },
    show: {
      prompt:
        "A lab freezer alarm sounds whenever its interior temperature T rises above -5°C. Which inequality and number-line description represent the alarm condition?",
      choices: [
        "T < -5, open circle at -5 shaded left",
        "T > -5, open circle at -5 shaded right",
        "T >= -5, closed dot at -5 shaded right",
      ],
      correct: 1,
      rubric: {
        what: "writing inequalities for real-world constraints and graphing their infinite solution sets on number lines",
        notYet:
          "Reverses the inequality symbol, shades the opposite direction, or uses closed and open endpoints interchangeably.",
        partly:
          "Writes inequalities for direct phrases accurately, yet needs prompting on 'at least' or 'at most' wording and infinite decimal solutions.",
        yes: "Writes accurate inequalities for real-world limits, selects matching open or closed endpoints, and shades the infinite solution ray accurately.",
      },
    },
  },

  "ccss.math.6.ee.c.9": {
    materials:
      "two-variable input-output tables, Quadrant I coordinate grids, situation cards, and straightedge rulers",
    teach:
      "When two quantities vary together, the independent variable is the input you choose or track first (graphed on the horizontal axis), and the dependent variable changes in response (graphed on the vertical axis). An equation expresses the exact rule linking them: if a train travels at a steady 65 miles per hour, hours t is independent, distance d is dependent, and d = 65t. Every row of the table—(1, 65), (2, 130), (3, 195)—becomes a plotted point on the coordinate plane, letting you analyze the relationship across table, graph, and equation.",
    guided: {
      prompt:
        "A landscaper earns $14 for each lawn mowed. Total earnings e depend on the number of lawns n. Which variable is independent, and what equation relates them?",
      choices: [
        "e is independent; n = 14e",
        "n is independent; e = 14n",
        "n is independent; e = n + 14",
      ],
      correct: 1,
      hint: "Ask which quantity you choose first (lawns mowed) and which quantity is calculated from it (dollars earned).",
    },
    practice: {
      prompt:
        "A pump table records minutes m = 0, 2, 4, 6 and total liters pumped L = 0, 18, 36, 54. Which equation fits every pair and predicts the liters pumped in 10 minutes?",
      choices: [
        "L = 18m; 180 liters in 10 minutes",
        "L = m + 18; 28 liters in 10 minutes",
        "L = 9m; 90 liters in 10 minutes",
      ],
      correct: 2,
    },
    sort: {
      prompt:
        "Sort each changing quantity by whether it acts as the independent variable (x-axis) or the dependent variable (y-axis).",
      pairs: [
        ["Number of movie tickets purchased (t)", "Independent variable (x-axis)"],
        ["Total cost paid at the box office (c)", "Dependent variable (y-axis)"],
        ["Hours a solar panel collects sunlight (h)", "Independent variable (x-axis)"],
        ["Total kilowatt-hours of energy generated (k)", "Dependent variable (y-axis)"],
      ],
    },
    check: {
      prompt:
        "A coordinate graph plots Theo's age t on the horizontal axis and his older sister Maya's age s on the vertical axis, passing through (4, 10), (7, 13), (11, 17), and (14, 20). Which equation relates s and t?",
      choices: ["s = t + 6", "s = 6t", "t = s + 6"],
      correct: 0,
    },
    reteach:
      "Read a relationship using the sentence frame '___ depends on ___': total cost depends on tickets bought, so cost is the dependent variable (y) and tickets bought is the independent variable (x). To find the equation from a table, test whether the output always adds the same constant to the input (like y = x + 6) or multiplies the input by the same constant factor (like y = 9x), checking at least three rows before deciding.",
    transfer: {
      setting: "In a 3D printing lab",
      prompt:
        "A 3D printer uses 12 grams of filament per keychain, modeled by f = 12k where k is keychains printed and f is filament in grams. Which plotted point lies on the graph, and what does it represent?",
      choices: [
        "(84, 7): 84 keychains use 7 grams of filament",
        "(7, 84): 7 keychains use 84 grams of filament",
        "(7, 19): 7 keychains use 19 grams of filament",
      ],
      correct: 1,
    },
    show: {
      prompt:
        "A delivery drone cruises at 25 miles per hour, linking flight hours h and distance d via d = 25h. Which variable assignment and table of (h, d) pairs accurately match the equation?",
      choices: [
        "d independent, h dependent: (50, 2), (100, 4), (150, 6)",
        "h independent, d dependent: (2, 27), (4, 29), (6, 31)",
        "h independent, d dependent: (2, 50), (4, 100), (6, 150)",
      ],
      correct: 2,
      rubric: {
        what: "relating independent and dependent variables with equations, tables, and graphs",
        notYet:
          "Reverses independent and dependent roles or writes an additive rule when the table shows a multiplicative rate.",
        partly:
          "Completes a table from a given equation accurately, yet needs support identifying the rule from plotted points or naming which variable depends on the other.",
        yes: "Distinguishes independent and dependent variables, writes accurate two-variable equations, and connects equations seamlessly to tables and graphs.",
      },
    },
  },

  // =========================================================================
  // GEOMETRY (4 skills)
  // =========================================================================

  "ccss.math.6.g.a.1": {
    materials:
      "grid-paper polygon cutouts, safety scissors, tangram tiles, right-angle squares, and dry-erase boards",
    teach:
      "You can find the area of almost any straight-sided polygon by decomposing it into rectangles and triangles or composing it into a larger rectangle. Slicing a right triangle off one end of a parallelogram and sliding it to the opposite side builds a rectangle of the same base b and perpendicular height h, proving A = bh (never use a slanted side for height). Two identical triangles form a parallelogram, so every triangle has area A = (1/2)bh—for example, a triangle with base 14 cm and perpendicular height 9 cm has area (1/2) × 14 × 9 = 63 square centimeters.",
    guided: {
      prompt:
        "A parallelogram has a base of 12 inches, a perpendicular height of 7 inches, and a slanted side of 8 inches. What is its area?",
      choices: [
        "96 square inches",
        "40 square inches",
        "84 square inches",
      ],
      correct: 2,
      hint: "Multiply the base by the perpendicular height that meets the base at a 90° angle, not the slanted side.",
    },
    practice: {
      prompt:
        "A triangular community-garden bed has a base of 16 feet and a perpendicular height of 11 feet. What is the area of the garden bed?",
      choices: [
        "88 square feet",
        "176 square feet",
        "44 square feet",
      ],
      correct: 0,
    },
    sort: {
      prompt:
        "Decompose or compose each polygon described on the left and match it to its exact area on the right.",
      pairs: [
        ["Right triangle with legs 10 cm and 6 cm", "30 sq cm"],
        ["Parallelogram with base 9 cm and height 5 cm", "45 sq cm"],
        ["Trapezoid with parallel bases 6 cm and 10 cm and height 4 cm", "32 sq cm"],
        ["Rectangle 8 cm by 7 cm minus a 2 cm by 3 cm corner cutout", "50 sq cm"],
      ],
    },
    check: {
      prompt:
        "A trapezoid-shaped banner has parallel bases measuring 10 meters and 18 meters, with a perpendicular height of 6 meters. What is the banner's area?",
      choices: [
        "168 square meters",
        "84 square meters",
        "60 square meters",
      ],
      correct: 1,
    },
    reteach:
      "Whenever a polygon looks unfamiliar, draw dotted lines straight across or straight down to break it into rectangles and right triangles, or box the entire shape inside one outer rectangle and subtract the empty corners. Mark every height with a small right-angle square so you never accidentally multiply by a slanted side. For triangles, check that you took half of base times height—doubling the triangle always forms a rectangle or parallelogram.",
    transfer: {
      setting: "Designing a stage floor",
      prompt:
        "A theater stage combines a 12-foot by 8-foot rectangular main deck with a triangular front apron that has a 12-foot base and 5-foot height. What is the total floor area?",
      choices: [
        "156 square feet",
        "108 square feet",
        "126 square feet",
      ],
      correct: 2,
    },
    show: {
      prompt:
        "An L-shaped art studio fits inside a 14-meter by 10-meter rectangle with a 6-meter by 4-meter storage closet removed from one corner. What is the studio's floor area?",
      choices: [
        "116 square meters",
        "164 square meters",
        "120 square meters",
      ],
      correct: 0,
      rubric: {
        what: "finding areas of triangles, quadrilaterals, and composite polygons by composing and decomposing",
        notYet:
          "Uses slanted side lengths as heights, computes perimeter instead of area, or omits the factor of 1/2 on triangles.",
        partly:
          "Calculates standalone rectangle and triangle areas accurately, yet needs support decomposing composite polygons or trapezoids.",
        yes: "Decomposes and composes polygons accurately using perpendicular heights to find areas of triangles, quadrilaterals, and real-world composite shapes.",
      },
    },
  },

  "ccss.math.6.g.a.2": {
    materials:
      "1/2-unit and 1/3-unit linking cubes, clear fractional-edge prism trays, fraction bars, and formula cards",
    teach:
      "The volume formulas V = lwh and V = Bh still hold when a right rectangular prism has fractional edge lengths, and unit-fraction cubes show why. A tiny cube with edge length 1/2 unit has volume (1/2) × (1/2) × (1/2) = 1/8 cubic unit because 8 of them pack cleanly into one 1 × 1 × 1 unit cube. Packing a prism of dimensions 2 1/2 by 1 1/2 by 1 units uses 5 × 3 × 2 = 30 half-unit cubes, giving 30 × (1/8) = 30/8 = 3 3/4 cubic units—identical to multiplying (5/2) × (3/2) × 1 = 15/4 = 3 3/4.",
    guided: {
      prompt:
        "How many cubes with edge length 1/2 inch pack completely inside a 1-inch unit cube, and what is the volume of one 1/2-inch cube?",
      choices: [
        "8 cubes, each with volume 1/8 cubic inch",
        "4 cubes, each with volume 1/4 cubic inch",
        "6 cubes, each with volume 1/6 cubic inch",
      ],
      correct: 0,
      hint: "Count 2 cubes along the length, 2 along the width, and 2 along the height, then multiply 2 × 2 × 2.",
    },
    practice: {
      prompt:
        "A rectangular wooden keepsake box measures 3 1/2 inches long, 2 inches wide, and 1 1/2 inches tall. Convert mixed numbers to fractions and find its volume.",
      choices: [
        "6 1/4 cubic inches",
        "10 1/2 cubic inches",
        "7 cubic inches",
      ],
      correct: 1,
    },
    sort: {
      prompt:
        "Compute the volume of each fractional-edge right rectangular prism and match it to the correct volume.",
      pairs: [
        ["Length 2 ft, width 3/4 ft, height 2 ft", "3 cubic feet"],
        ["Length 1 1/2 ft, width 1 1/2 ft, height 2 ft", "4 1/2 cubic feet"],
        ["Base area 5 1/4 sq ft, height 2/3 ft", "3 1/2 cubic feet"],
        ["Cube with edge length 1/3 ft", "1/27 cubic foot"],
      ],
    },
    check: {
      prompt:
        "A shipping box measures 2 1/3 feet long, 1 1/3 feet wide, and 1 foot high. How many 1/3-foot cubes fill it completely, and what is its volume?",
      choices: [
        "28 cubes; volume 28/3 cubic feet",
        "84 cubes; volume 84/9 cubic feet",
        "84 cubes; volume 3 1/9 cubic feet",
      ],
      correct: 2,
    },
    reteach:
      "Never multiply the whole-number parts and fractional parts of mixed numbers separately—that leaves out the cross-products! Instead, turn every mixed number into an improper fraction first: 3 1/2 becomes 7/2 and 1 1/2 becomes 3/2. Then multiply numerators straight across and denominators straight across (simplifying common factors beforehand if you like), and verify your answer by estimating with rounded whole numbers.",
    transfer: {
      setting: "In an aquarium workshop",
      prompt:
        "A desktop aquarium has a rectangular base area B = 6 1/4 square feet and is filled to a water height of 1 1/5 feet. Use V = Bh to find the volume of water.",
      choices: [
        "7 1/2 cubic feet",
        "6 1/20 cubic feet",
        "7 9/20 cubic feet",
      ],
      correct: 0,
    },
    show: {
      prompt:
        "A rectangular raised planter measures 4 1/2 feet long, 1 1/3 feet wide, and 1 1/2 feet deep. How many cubic feet of potting soil fill it to the rim?",
      choices: [
        "4 1/12 cubic feet",
        "9 cubic feet",
        "7 1/3 cubic feet",
      ],
      correct: 1,
      rubric: {
        what: "finding volumes of right rectangular prisms with fractional edge lengths using cube packing and formulas",
        notYet:
          "Multiplies whole parts and fractional parts separately or adds edge dimensions instead of multiplying them.",
        partly:
          "Applies V = lwh with simple fractions, yet needs support connecting unit-fraction cube counts to the volume formula.",
        yes: "Packs prisms conceptually with unit-fraction cubes and applies V = lwh and V = Bh accurately with mixed numbers and fractions.",
      },
    },
  },

  "ccss.math.6.g.a.3": {
    materials:
      "four-quadrant coordinate grids, dry-erase markers, colored vertex pins, and straightedge rulers",
    teach:
      "Polygons can be drawn anywhere across all four quadrants of the coordinate plane by plotting ordered pairs and connecting consecutive vertices. When two vertices share the same y-coordinate, they form a horizontal segment; when they share the same x-coordinate, they form a vertical segment. To find that side length, check whether the differing coordinates lie on opposite sides of zero (add their absolute values) or on the same side of zero (subtract their absolute values): from (-4, 3) to (5, 3) crosses the y-axis, so its length is |-4| + |5| = 9 units.",
    guided: {
      prompt:
        "Two adjacent corners of a rectangle lie at (-6, 4) and (3, 4). What is the length of the horizontal side connecting them?",
      choices: ["3 units", "9 units", "10 units"],
      correct: 1,
      hint: "Both points share y = 4, and their x-coordinates sit on opposite sides of 0, so add |-6| and |3|.",
    },
    practice: {
      prompt:
        "Three vertices of a rectangle are plotted at (-3, 5), (4, 5), and (4, -1). What are the coordinates of the fourth vertex, and what is the rectangle's perimeter?",
      choices: [
        "(-1, -3) with perimeter 26 units",
        "(-3, -1) with perimeter 13 units",
        "(-3, -1) with perimeter 26 units",
      ],
      correct: 2,
    },
    sort: {
      prompt:
        "Match each pair of aligned polygon vertices to the exact length and orientation of the side between them.",
      pairs: [
        ["(-5, 2) and (4, 2)", "9 units (horizontal)"],
        ["(3, -1) and (3, -8)", "7 units (vertical)"],
        ["(-2, 6) and (-2, -4)", "10 units (vertical)"],
        ["(-9, -3) and (-1, -3)", "8 units (horizontal)"],
      ],
    },
    check: {
      prompt:
        "A right triangle on a coordinate plane has vertices A(-4, -2), B(2, -2), and C(-4, 6). What is the area of triangle ABC?",
      choices: [
        "24 square units",
        "48 square units",
        "14 square units",
      ],
      correct: 0,
    },
    reteach:
      "Trace the segment from one corner to the next while watching whether you cross an axis. If you cross zero—moving from x = -6 to x = 3—you travel 6 steps to reach the y-axis plus 3 more steps beyond it, making 6 + 3 = 9 units total. If both endpoints sit in the same quadrant—moving from y = -1 to y = -8—you stay on the same side of the x-axis, so subtract their distances from zero: 8 - 1 = 7 units.",
    transfer: {
      setting: "Mapping a city park",
      prompt:
        "On a park coordinate map where 1 grid unit represents 10 meters, a rectangular playground has vertices at (-5, 3), (3, 3), (3, -2), and (-5, -2). What is the playground's actual perimeter in meters?",
      choices: ["130 meters", "260 meters", "400 meters"],
      correct: 1,
    },
    show: {
      prompt:
        "A rectangular courtyard is plotted with corners at (-6, 4), (2, 4), (2, -3), and (-6, -3). What are its side lengths and area?",
      choices: [
        "Width 4 units, height 1 unit, area 4 square units",
        "Width 8 units, height 7 units, area 30 square units",
        "Width 8 units, height 7 units, area 56 square units",
      ],
      correct: 2,
      rubric: {
        what: "plotting polygons across four quadrants and computing horizontal and vertical side lengths, perimeters, and areas",
        notYet:
          "Subtracts absolute values when segments cross an axis, reverses x- and y-coordinates, or confuses perimeter with area.",
        partly:
          "Finds individual horizontal or vertical side lengths accurately, yet needs prompting to complete a missing vertex or compute total area.",
        yes: "Plots four-quadrant polygon vertices accurately and uses coordinate distances to solve multi-step side-length, perimeter, and area problems.",
      },
    },
  },

  "ccss.math.6.g.a.4": {
    materials:
      "foldable cardboard 3D nets (prisms and pyramids), grid paper, rulers, and face-inventory checklists",
    teach:
      "Unfolding a three-dimensional solid along its edges produces a flat two-dimensional net made of rectangles and triangles. Surface area is the sum of the areas of ALL faces in that net. A rectangular prism unfolds into 6 rectangles arranged in three congruent pairs (top/bottom, front/back, left/right), a triangular prism unfolds into 2 congruent triangular bases plus 3 rectangular faces, and a square pyramid unfolds into 1 square base plus 4 congruent triangular lateral faces. For a box measuring 5 cm by 3 cm by 2 cm, the total surface area is 2(15) + 2(10) + 2(6) = 62 square centimeters.",
    guided: {
      prompt:
        "A square pyramid unfolds into a square base with edge 6 inches and four congruent triangular faces, each with base 6 inches and height 5 inches. What is the pyramid's total surface area?",
      choices: [
        "156 square inches",
        "51 square inches",
        "96 square inches",
      ],
      correct: 2,
      hint: "Add the square base area (6 × 6) to four times one triangle's area (1/2 × 6 × 5).",
    },
    practice: {
      prompt:
        "A rectangular gift box measures 8 inches long, 4 inches wide, and 3 inches tall. Find the total surface area of all six faces.",
      choices: [
        "136 square inches",
        "96 square inches",
        "68 square inches",
      ],
      correct: 0,
    },
    sort: {
      prompt:
        "Match each three-dimensional solid to the exact inventory of flat faces that forms its net.",
      pairs: [
        ["Cube", "6 congruent squares"],
        ["Rectangular prism (non-cube)", "3 pairs of congruent rectangles"],
        ["Triangular prism", "2 congruent triangles and 3 rectangles"],
        ["Square pyramid", "1 square and 4 congruent triangles"],
      ],
    },
    check: {
      prompt:
        "A triangular-prism tent has two right-triangle ends with legs 6 ft and 8 ft and hypotenuse 10 ft, and the tent is 9 ft long. Including the floor, what is the total surface area of all five faces?",
      choices: [
        "240 square feet",
        "264 square feet",
        "216 square feet",
      ],
      correct: 1,
    },
    reteach:
      "Before adding a single number, write a face checklist and count how many faces the solid has—6 for a rectangular prism, 5 for a triangular prism or square pyramid. Label every rectangle and triangle on a rough sketch of the net with its own base and height, then cross off each face as you record its area. Keeping surface area (wrapping the outside in square units) distinct from volume (filling the inside in cubic units) prevents multiplying l × w × h by mistake.",
    transfer: {
      setting: "Building an open storage bin",
      prompt:
        "A woodworker builds an open-top storage crate (bottom and four sides, no lid) measuring 10 inches long, 6 inches wide, and 4 inches tall. How many square inches of wood are needed?",
      choices: [
        "248 square inches",
        "240 square inches",
        "188 square inches",
      ],
      correct: 2,
    },
    show: {
      prompt:
        "Compare a cube with edge length 7 cm and a square pyramid with base edge 8 cm and triangular face height 10 cm. Which solid has the greater surface area, and by how much?",
      choices: [
        "The cube, by 70 square centimeters",
        "The pyramid, by 90 square centimeters",
        "The cube, by 30 square centimeters",
      ],
      correct: 0,
      rubric: {
        what: "representing 3D figures with nets and calculating surface areas of prisms and pyramids",
        notYet:
          "Computes volume instead of surface area, omits faces from the net, or neglects the factor of 1/2 on triangular faces.",
        partly:
          "Finds surface area of rectangular prisms accurately, yet needs support on triangular prisms, pyramids, or open-top contexts.",
        yes: "Matches solids to their nets accurately and sums every face area—including contextual adjustments—for prisms and pyramids.",
      },
    },
  },

  // =========================================================================
  // THE NUMBER SYSTEM (13 skills)
  // =========================================================================

  "ccss.math.6.ns.a.1": {
    materials:
      "fraction-strip kits, common-denominator area grids, measuring-cup visuals, and dry-erase boards",
    teach:
      "Dividing one fraction by another—(a/b) ÷ (c/d)—asks how many groups of size c/d fit inside a/b, or how large one whole group is when a/b makes up c/d of a group. Visually, rewriting both fractions with a common denominator makes the count direct: 3/4 ÷ 1/8 = 6/8 ÷ 1/8 = 6, because six one-eighth pieces fit inside six eighths. Algebraically, dividing by c/d is equivalent to multiplying by its reciprocal d/c: (2/3) ÷ (3/4) = (2/3) × (4/3) = 8/9, which checks by multiplying back: (8/9) × (3/4) = 24/36 = 2/3.",
    guided: {
      prompt:
        "Calculate 3/4 ÷ 1/8 and explain what the quotient tells you about the two fractions.",
      choices: [
        "6, because six pieces of size 1/8 fit inside 3/4",
        "3/32, because multiplying straight across gives 3/32",
        "1/6, because 1/8 divided by 3/4 equals 1/6",
      ],
      correct: 0,
      hint: "Rewrite 3/4 as 6/8 (or multiply 3/4 by the reciprocal 8/1) to count how many eighths make 3/4.",
    },
    practice: {
      prompt:
        "Compute the quotient 5/6 ÷ 2/3 and express your answer in simplest form.",
      choices: ["5/9", "1 1/4", "4/5"],
      correct: 1,
    },
    sort: {
      prompt:
        "Evaluate each fraction division problem and match it to its exact quotient.",
      pairs: [
        ["2/3 ÷ 1/6", "Quotient 4"],
        ["3/5 ÷ 3/10", "Quotient 2"],
        ["1/2 ÷ 3/4", "Quotient 2/3"],
        ["2 1/4 ÷ 3/4", "Quotient 3"],
      ],
    },
    check: {
      prompt:
        "A rectangular garden strip has an area of 3/4 square yard and a width of 1/2 yard. What is the length of the garden strip?",
      choices: ["3/8 yard", "2/3 yard", "1 1/2 yards"],
      correct: 2,
    },
    reteach:
      "Two visual checks prevent flipping the wrong fraction. First, convert both fractions to the same denominator and simply divide the numerators: for 5/6 ÷ 2/3, rewrite as 5/6 ÷ 4/6 = 5 ÷ 4 = 5/4 = 1 1/4. Second, estimate reasonableness: since 2/3 is slightly smaller than 5/6, slightly MORE than 1 group of 2/3 must fit inside 5/6, immediately ruling out answers less than 1.",
    transfer: {
      setting: "At a trail-mix station",
      prompt:
        "A hiker starts with 2 1/2 cups of roasted almonds and measures 5/8 cup into each snack pouch. How many full pouches can the hiker fill?",
      choices: ["4 pouches", "1 9/16 pouches", "2 pouches"],
      correct: 0,
    },
    show: {
      prompt:
        "It takes 2/3 of a can of primer to coat 4/5 of a wooden bench. At that same rate, how much primer is needed for 1 complete bench?",
      choices: [
        "8/15 of a can",
        "5/6 of a can",
        "1 1/5 cans",
      ],
      correct: 1,
      rubric: {
        what: "dividing fractions by fractions and interpreting quotients in visual models and story contexts",
        notYet:
          "Multiplies the two fractions directly or inverts the dividend instead of the divisor.",
        partly:
          "Computes fraction quotients procedurally with reciprocals, yet needs support setting up the division order in word problems.",
        yes: "Models, computes, and checks fraction-by-fraction division accurately and interprets what each quotient counts in context.",
      },
    },
  },

  "ccss.math.6.ns.b.2": {
    materials:
      "place-value lined division grid paper, estimation check strips, and dry-erase boards",
    teach:
      "The standard long-division algorithm breaks a large dividend apart from its largest place value down to its ones place while keeping every digit locked in its proper column. Repeat four steps—divide, multiply, subtract, and bring down—checking after every subtraction that the remainder is smaller than the divisor. Whenever a partial dividend is smaller than the divisor, write 0 in that place of the quotient before bringing down the next digit: in 4,968 ÷ 24, 49 ÷ 24 = 2 (remainder 1), bringing down 6 gives 16 < 24 (record 0 in the tens place), and bringing down 8 gives 168 ÷ 24 = 7, yielding 207 (check: 24 × 207 = 4,968).",
    guided: {
      prompt:
        "Use the standard long-division algorithm to find the exact quotient of 5,616 ÷ 18.",
      choices: ["302", "312", "32"],
      correct: 1,
      hint: "18 goes into 56 three times (54), leaving 2; bring down 1 to divide 21 by 18, then bring down 6.",
    },
    practice: {
      prompt:
        "Divide 7,344 ÷ 36 with the standard algorithm, keeping every place-value digit aligned in the quotient.",
      choices: ["24", "214", "204"],
      correct: 2,
    },
    sort: {
      prompt:
        "Match each multi-digit division expression on the left to its exact whole-number quotient on the right.",
      pairs: [
        ["2,808 ÷ 12", "234"],
        ["4,536 ÷ 18", "252"],
        ["8,208 ÷ 27", "304"],
        ["3,795 ÷ 15", "253"],
      ],
    },
    check: {
      prompt:
        "A supply warehouse packs 9,520 pencils evenly into cartons holding 32 pencils each. How many full cartons are packed, and how many pencils remain?",
      choices: [
        "297 full cartons with 16 pencils left over",
        "296 full cartons with 48 pencils left over",
        "298 full cartons with 0 pencils left over",
      ],
      correct: 0,
    },
    reteach:
      "Before starting long division, make a quick two-second magnitude estimate: for 7,344 ÷ 36, notice 36 × 200 = 7,200, so the answer MUST be a three-digit number slightly above 200—immediately catching a skipped middle zero that would produce 24. Turning lined notebook paper sideways so each digit sits in its own vertical lane keeps every bring-down arrow and quotient column cleanly aligned.",
    transfer: {
      setting: "Coordinating a band trip",
      prompt:
        "A school band fundraiser collects $13,860 to divide equally among 45 band members toward travel costs. How much does each member receive?",
      choices: [
        "$38 per member",
        "$308 per member",
        "$318 per member",
      ],
      correct: 1,
    },
    show: {
      prompt:
        "Carry out the standard long-division algorithm to compute 21,476 ÷ 52.",
      choices: ["403", "423", "413"],
      correct: 2,
      rubric: {
        what: "dividing multi-digit whole numbers accurately using the standard long-division algorithm",
        notYet:
          "Drops placeholder zeros in the quotient, leaves a remainder larger than the divisor, or misaligns place-value columns.",
        partly:
          "Completes basic long-division steps accurately, yet makes regrouping or estimation slips with two-digit divisors.",
        yes: "Executes the standard long-division algorithm fluently across multi-digit dividends and divisors, recording zero placeholders and verifying results by multiplication.",
      },
    },
  },

  "ccss.math.6.ns.b.3": {
    materials:
      "decimal place-value mats, grid alignment sheets, power-of-10 shift sliders, and dry-erase boards",
    teach:
      "Standard decimal algorithms rely on place value, yet each operation handles the decimal point differently. When adding or subtracting, align the decimal points vertically and annex trailing zeros so every column matches (14.3 - 6.78 = 14.30 - 6.78 = 7.52). When multiplying, multiply as whole numbers and count the total decimal places across both factors (2.4 × 0.35 gives 840 with 1 + 2 = 3 decimal places, or 0.84). When dividing by a decimal, multiply both divisor and dividend by the same power of 10 until the divisor is a whole number (7.56 ÷ 0.6 = 75.6 ÷ 6 = 12.6), then place the quotient's decimal point straight above the shifted dividend's point.",
    guided: {
      prompt:
        "Subtract 18.4 - 6.75 using the standard decimal subtraction algorithm.",
      choices: ["12.35", "11.75", "11.65"],
      correct: 2,
      hint: "Rewrite 18.4 as 18.40 so hundredths line up with hundredths, then regroup across the tenths column.",
    },
    practice: {
      prompt:
        "Calculate the exact product 3.45 × 2.6 using the standard decimal multiplication algorithm.",
      choices: ["8.97", "89.7", "0.897"],
      correct: 0,
    },
    sort: {
      prompt:
        "Evaluate each multi-digit decimal operation and match it to its exact result.",
      pairs: [
        ["12.48 + 5.7", "18.18"],
        ["9.2 - 3.64", "5.56"],
        ["1.8 × 0.45", "0.81"],
        ["6.48 ÷ 0.9", "7.2"],
      ],
    },
    check: {
      prompt:
        "Find the quotient 11.04 ÷ 2.4 by first rewriting the division with a whole-number divisor.",
      choices: ["0.46", "4.6", "46"],
      correct: 1,
    },
    reteach:
      "Use a quick whole-number estimate as a decimal-point detector on every single problem. For 3.45 × 2.6, think 3.5 × 2.5 ≈ 9, so the decimal point can only belong in 8.97—never 89.7 or 0.897. For 11.04 ÷ 2.4, think 'about how many 2.5s fit in 11?' About 4.5, confirming 4.6 immediately. Estimation turns decimal placement from guesswork into verification.",
    transfer: {
      setting: "At a bulk-food market",
      prompt:
        "A chef buys 3.2 pounds of roasted almonds priced at $7.85 per pound and pays with a $30.00 bill. How much change should the chef receive?",
      choices: ["$5.88", "$4.78", "$4.88"],
      correct: 2,
    },
    show: {
      prompt:
        "During a steady storm, a rain gauge collected 15.75 liters of water over 1.25 hours. What was the collection rate in liters per hour?",
      choices: [
        "12.6 liters per hour",
        "1.26 liters per hour",
        "14.5 liters per hour",
      ],
      correct: 0,
      rubric: {
        what: "adding, subtracting, multiplying, and dividing multi-digit decimals with standard algorithms",
        notYet:
          "Misaligns decimal places during addition or subtraction, shifts only the divisor in division, or misplaces the product's decimal point.",
        partly:
          "Adds and subtracts decimals accurately, yet needs support placing decimal points in multi-digit multiplication or decimal division.",
        yes: "Fluently executes standard algorithms across all four decimal operations and verifies decimal placement with place-value estimates.",
      },
    },
  },

  "ccss.math.6.ns.b.4": {
    materials:
      "factor-pair T-charts, prime-factorization trees, multiple strips, and distributive-factoring cards",
    teach:
      "The greatest common factor (GCF) of two whole numbers is the largest positive integer that divides both evenly, while the least common multiple (LCM) is the smallest positive integer that both divide into. For 36 and 48, listing factors shows GCF(36, 48) = 12; for 8 and 12, listing multiples shows LCM(8, 12) = 24. Using the GCF with the distributive property rewrites a sum as a product whose inside addends share no common factor greater than 1: 36 + 48 = 12(3 + 4).",
    guided: {
      prompt:
        "Find the greatest common factor of 42 and 70, and use that GCF to rewrite 42 + 70 with the distributive property.",
      choices: ["14(3 + 5)", "7(6 + 10)", "21(2 + 5)"],
      correct: 0,
      hint: "List all factor pairs of 42 and 70; choose the largest shared factor so the two numbers left inside the parentheses share no factor above 1.",
    },
    practice: {
      prompt:
        "Find the least common multiple (LCM) of 9 and 12.",
      choices: ["LCM = 3", "LCM = 36", "LCM = 108"],
      correct: 1,
    },
    sort: {
      prompt:
        "Compute each greatest common factor or least common multiple and match it to its exact value.",
      pairs: [
        ["GCF of 54 and 72", "18"],
        ["LCM of 6 and 8", "24"],
        ["GCF of 60 and 84", "12"],
        ["LCM of 10 and 12", "60"],
      ],
    },
    check: {
      prompt:
        "A volunteer has 48 granola bars and 64 juice boxes to pack into identical snack bags with nothing left over. What is the greatest number of identical bags she can assemble, and what goes into each bag?",
      choices: [
        "8 bags, each with 6 granola bars and 8 juice boxes",
        "192 bags, each with 4 granola bars and 3 juice boxes",
        "16 bags, each with 3 granola bars and 4 juice boxes",
      ],
      correct: 2,
    },
    reteach:
      "Keep GCF and LCM straight by watching the size of the answer: Factors are equal to or SMALLER than the given numbers (you break numbers down to share items evenly), while Multiples are equal to or LARGER than the given numbers (you repeat intervals until two cycles line up). When factoring a sum like 56 + 84, peek inside the parentheses—if those two numbers still share a factor like 2 or 4, you have not yet pulled out the GREATEST common factor.",
    transfer: {
      setting: "At a city transit hub",
      prompt:
        "Express Bus A departs every 8 minutes and Express Bus B departs every 10 minutes. Both leave the hub together at 2:00 PM. At what time will both buses next depart together?",
      choices: ["2:40 PM", "2:18 PM", "3:20 PM"],
      correct: 0,
    },
    show: {
      prompt:
        "Use the greatest common factor of 56 and 84 to rewrite 56 + 84 as a product where the two numbers inside parentheses have no common factor greater than 1.",
      choices: ["14(4 + 6)", "28(2 + 3)", "7(8 + 12)"],
      correct: 1,
      rubric: {
        what: "finding GCF and LCM and factoring sums with the distributive property",
        notYet:
          "Confuses greatest common factor with least common multiple or multiplies the two numbers instead of finding the least common multiple.",
        partly:
          "Finds a common factor or common multiple accurately, yet stops short of the greatest factor or least multiple.",
        yes: "Determines GCF and LCM accurately, distinguishes sharing vs. cycle contexts, and factors sums completely using the GCF.",
      },
    },
  },

  "ccss.math.6.ns.c.5": {
    materials:
      "vertical sea-level and thermometer charts, signed-value context cards, and dry-erase number lines",
    teach:
      "Positive and negative numbers represent quantities that have opposite directions relative to a meaningful reference value of 0. Above and below sea level, temperatures above and below freezing, bank deposits and withdrawals, and elevation gains or losses all use signs to record direction. Naming what 0 means in the specific context is essential: on an elevation map, +420 ft is 420 feet above sea level, -85 ft is 85 feet below sea level, and 0 ft stands for sea level itself—not 'nothing' or 'missing data.'",
    guided: {
      prompt:
        "A marine survey logs a coral reef at -38 meters and a coastal cliff at +115 meters. What does 0 meters represent in this elevation system?",
      choices: [
        "The deepest trench on the ocean floor",
        "Sea level, the boundary between heights above water and depths below water",
        "The midpoint halfway between the cliff top and the reef",
      ],
      correct: 1,
      hint: "Look for the real-world reference boundary where positive elevations stop and negative depths begin.",
    },
    practice: {
      prompt:
        "In a checking-account ledger, a $45 deposit is recorded as +45. How should a $28 withdrawal be recorded, and what does 0 represent in that column?",
      choices: [
        "+28, with 0 meaning the account holds $28",
        "-28, with 0 meaning the account is closed",
        "-28, with 0 meaning neither a deposit nor a withdrawal occurred",
      ],
      correct: 2,
    },
    sort: {
      prompt:
        "Match each real-world directional description to the signed integer that represents it.",
      pairs: [
        ["A submarine dives 140 meters below sea level", "-140"],
        ["A hiker climbs 140 meters above sea level", "+140"],
        ["A football team loses 7 yards on a play", "-7"],
        ["A thermometer reads 7 degrees above 0°C", "+7"],
      ],
    },
    check: {
      prompt:
        "A weather station uses Celsius temperatures where 0°C is the freezing point of water. Dawn reads -12°C and afternoon reads +4°C. Which explanation is accurate?",
      choices: [
        "Dawn is 12°C below water's freezing point, and afternoon is 4°C above freezing",
        "Dawn is 12°C above freezing, and afternoon dropped by 4°C",
        "Zero degrees means the station recorded no temperature at dawn",
      ],
      correct: 0,
    },
    reteach:
      "Every signed-number story has a 'home base' labeled 0, with one direction chosen as positive (+) and the exact reverse direction chosen as negative (-). Before assigning a sign, write a one-line key at the top of your paper—such as '0 = par, + = strokes over par, - = strokes under par.' That key keeps signs consistent and explains what zero actually measures in that setting.",
    transfer: {
      setting: "At rocket mission control",
      prompt:
        "Mission control tracks time relative to liftoff: -45 seconds means 45 seconds before ignition and +120 seconds means 120 seconds after liftoff. What does 0 represent, and how is 20 seconds before liftoff written?",
      choices: [
        "0 is when the rocket reaches orbit; 20 seconds before liftoff is +20",
        "0 is the exact moment of liftoff; 20 seconds before liftoff is -20",
        "0 is one minute before launch; 20 seconds before liftoff is -40",
      ],
      correct: 1,
    },
    show: {
      prompt:
        "In a golf tournament, scores relative to par use -3 for 3 strokes under par and +2 for 2 strokes over par. What does 0 represent, and what integer records 4 strokes under par?",
      choices: [
        "0 means 0 total strokes taken; 4 under par is +4",
        "0 means finishing 1 stroke under par; 4 under par is -4",
        "0 means shooting exactly par; 4 under par is -4",
      ],
      correct: 2,
      rubric: {
        what: "representing opposite-direction quantities with positive and negative numbers and explaining 0 in context",
        notYet:
          "Uses unsigned numbers for opposite directions or explains 0 as 'nothing' rather than the contextual reference point.",
        partly:
          "Assigns positive and negative signs accurately to standard cues like above/below, yet needs prompting to define what 0 stands for.",
        yes: "Uses signed numbers accurately for opposite-direction real-world quantities and clearly explains the contextual meaning of 0.",
      },
    },
  },

  "ccss.math.6.ns.c.6a": {
    materials:
      "hinged mirror-fold number lines, integer counters, double-sign flip cards, and dry-erase boards",
    teach:
      "Every nonzero rational number has a mirror-image opposite located the exact same distance from 0 on the other side of the number line: +6 sits 6 units right of 0, and its opposite -6 sits 6 units left of 0. Applying the minus sign means 'take the opposite of,' which flips a point across 0. Taking the opposite twice—written -(-3)—flips 3 to -3 and right back across 0 to +3, so -(-3) = 3. Because 0 lies directly on the mirror line itself, 0 is its own opposite.",
    guided: {
      prompt:
        "What number equals -(-11), and where is it located on a horizontal number line?",
      choices: [
        "-11, located 11 units to the left of 0",
        "0, because two opposite signs cancel to zero",
        "11, located 11 units to the right of 0",
      ],
      correct: 2,
      hint: "Read -(-11) as 'the opposite of negative 11' and reflect -11 across 0 to the positive side.",
    },
    practice: {
      prompt:
        "Point P is plotted at -4 1/2 on a horizontal number line. Where does the opposite of P sit, and how do both points compare in distance from 0?",
      choices: [
        "At +4 1/2, the same distance of 4 1/2 units from 0 on the right side",
        "At -4 1/2, on the exact same side of 0",
        "At +1/2, sitting 4 units closer to 0",
      ],
      correct: 0,
    },
    sort: {
      prompt:
        "Match each opposite-sign expression on the left to its exact simplified value on the right.",
      pairs: [
        ["The opposite of 9", "Equals -9"],
        ["-(-7.5)", "Equals 7.5"],
        ["The opposite of 0", "Equals 0"],
        ["-(-(-4))", "Equals -4"],
      ],
    },
    check: {
      prompt:
        "On a vertical thermometer, reading A is 0°C and reading B is -8°C. What are the opposites of A and B?",
      choices: ["-1°C and +8°C", "0°C and +8°C", "0°C and -8°C"],
      correct: 1,
    },
    reteach:
      "Fold a paper number line sharply at 0 so the positive and negative halves press flat together. Any two numbers that touch through the fold—like -4.5 and +4.5—are exact opposites. Think of each leading minus sign as one flip across that crease: one flip sends 4 to -4, two flips send it back to +4, and three flips send it back to -4 again. Zero sits right on the crease, so flipping it leaves it at 0.",
    transfer: {
      setting: "Correcting a club ledger",
      prompt:
        "A club treasurer records a $24 refund as -24. Undoing that entry takes its opposite, -(-24). What value and meaning does -(-24) represent?",
      choices: [
        "-$24, issuing a second refund",
        "$0, removing all numbers from the balance",
        "+$24, restoring a $24 positive charge",
      ],
      correct: 2,
    },
    show: {
      prompt:
        "Number m lies 6.2 units to the left of 0 on the number line. What are the exact values of m, -m, and -(-m)?",
      choices: [
        "m = -6.2, -m = 6.2, and -(-m) = -6.2",
        "m = -6.2, -m = -6.2, and -(-m) = 6.2",
        "m = 6.2, -m = -6.2, and -(-m) = 0",
      ],
      correct: 0,
      rubric: {
        what: "finding opposites on the number line and interpreting double-opposite notation -(-a) = a",
        notYet:
          "Treats -m as always negative regardless of m's sign, or believes -(-a) equals 0 or -a.",
        partly:
          "Identifies opposites of positive integers accurately, yet needs support simplifying -(-a) or opposites of negative fractions and decimals.",
        yes: "Locates opposites symmetrically across 0, recognizes 0 as its own opposite, and simplifies nested opposite signs accurately.",
      },
    },
  },

  "ccss.math.6.ns.c.6b": {
    materials:
      "four-quadrant sign-rule mats, axis mirror cards, colored coordinate counters, and dry-erase grids",
    teach:
      "The signs of an ordered pair (x, y) immediately identify its quadrant on the coordinate plane, numbered counterclockwise from the upper right: Quadrant I is (+, +), Quadrant II is (-, +), Quadrant III is (-, -), and Quadrant IV is (+, -), while any point with a 0 coordinate sits directly on an axis. When two ordered pairs differ only in sign, they are mirror reflections across an axis: flipping the x-sign from (x, y) to (-x, y) reflects horizontally across the y-axis, and flipping the y-sign from (x, y) to (x, -y) reflects vertically across the x-axis—so (-3, 5) reflected across the x-axis lands at (-3, -5).",
    guided: {
      prompt:
        "Use the signs of the ordered pair (-7, 4) to determine which quadrant contains this point.",
      choices: ["Quadrant II", "Quadrant IV", "Quadrant III"],
      correct: 0,
      hint: "A negative x-coordinate moves left from the origin, and a positive y-coordinate moves up.",
    },
    practice: {
      prompt:
        "Point A is located at (5, -3). What are the coordinates of the image when Point A is reflected across the y-axis?",
      choices: ["(5, 3)", "(-5, -3)", "(-5, 3)"],
      correct: 1,
    },
    sort: {
      prompt:
        "Match each ordered pair on the left to its exact quadrant or axis location on the right.",
      pairs: [
        ["(6, -2)", "Quadrant IV"],
        ["(-4, -9)", "Quadrant III"],
        ["(-8, 3)", "Quadrant II"],
        ["(0, -5)", "On the y-axis"],
      ],
    },
    check: {
      prompt:
        "Points P(-4, 6) and Q(-4, -6) have the same x-coordinate and opposite y-coordinates. What geometric relationship connects P and Q?",
      choices: [
        "Reflection across the y-axis",
        "Both points lie inside Quadrant III",
        "Reflection across the x-axis",
      ],
      correct: 2,
    },
    reteach:
      "Draw a bold capital C across the four quadrants starting in the upper-right (I), sweeping left (II), dropping down (III), and finishing at the bottom-right (IV)—the order of the quadrants traces that exact C. For reflections, name the axis you are crossing: crossing the vertical y-axis changes your left-right position (x flips sign while y stays put), whereas crossing the horizontal x-axis changes your up-down position (y flips sign while x stays put).",
    transfer: {
      setting: "Designing a symmetrical logo",
      prompt:
        "A graphic designer places a star at (-2.5, -4) in Quadrant III, reflects it across the y-axis, and then reflects that result across the x-axis. Where does the final star sit?",
      choices: [
        "(2.5, 4) in Quadrant I",
        "(2.5, -4) in Quadrant IV",
        "(-2.5, 4) in Quadrant II",
      ],
      correct: 0,
    },
    show: {
      prompt:
        "Point M(3, -8) is reflected across the x-axis to create point M'. What are the coordinates and quadrant of M'?",
      choices: [
        "(-3, -8) in Quadrant III",
        "(3, 8) in Quadrant I",
        "(-3, 8) in Quadrant II",
      ],
      correct: 1,
      rubric: {
        what: "identifying quadrants from coordinate signs and interpreting sign flips as axis reflections",
        notYet:
          "Confuses Quadrant II with Quadrant IV or flips the x-coordinate when reflecting across the x-axis.",
        partly:
          "Matches coordinate sign pairs to quadrants accurately, yet needs a prompt to verify which coordinate flips across a named axis.",
        yes: "Determines quadrants directly from signs and accurately predicts and explains reflections across the x-axis, y-axis, or both axes.",
      },
    },
  },

  "ccss.math.6.ns.c.6c": {
    materials:
      "fractional-tick horizontal and vertical number lines, four-quadrant decimal grids, and dry-erase markers",
    teach:
      "Every rational number—positive or negative, whole, fraction, or decimal—has one exact address on a number line, and every pair of rational numbers marks one exact point on the coordinate plane. On the negative side, count AWAY from 0 toward the left (or downward on a vertical line): -2.5 lies halfway between -2 and -3, never between -1 and -2, and -1 3/4 sits three-quarters of a unit past -1 heading toward -2. On a coordinate grid, move horizontally by the first coordinate from (0, 0) and then vertically by the second coordinate, splitting grid intervals into halves or quarters whenever needed.",
    guided: {
      prompt:
        "Between which two consecutive integers does -3.75 lie on a horizontal number line, and which integer is it closer to?",
      choices: [
        "Between -3 and -2, closer to -2",
        "Between -4 and -3, closer to -4",
        "Between -4 and -3, closer to -3",
      ],
      correct: 1,
      hint: "Start at 0, move 3 full units left to -3, and then move 0.75 of another unit farther left toward -4.",
    },
    practice: {
      prompt:
        "Each unit interval on a horizontal number line is divided into fourths. Where is -1 3/4 plotted?",
      choices: [
        "One quarter-unit to the right of -1",
        "Three quarter-units to the right of -1",
        "Three quarter-units to the left of -1, between -1 and -2",
      ],
      correct: 2,
    },
    sort: {
      prompt:
        "Match each rational number or ordered pair on the left to its exact plotted position on the right.",
      pairs: [
        ["-2.5 on a horizontal number line", "Halfway between -2 and -3"],
        ["-0.25 on a vertical number line", "One-quarter unit below 0"],
        ["(1.5, -2) on a coordinate grid", "1.5 units right of origin, 2 units down"],
        ["(-3, 0.5) on a coordinate grid", "3 units left of origin, 0.5 unit up"],
      ],
    },
    check: {
      prompt:
        "Starting from the origin (0, 0) on a four-quadrant coordinate plane, which moves accurately plot the point (-2.5, -1.5)?",
      choices: [
        "Move 2.5 units left along the x-axis, then 1.5 units down",
        "Move 1.5 units left along the x-axis, then 2.5 units down",
        "Move 2.5 units right along the x-axis, then 1.5 units down",
      ],
      correct: 0,
    },
    reteach:
      "To avoid plotting negative decimals in the wrong interval, read -3.75 aloud as 'three and three-quarters steps in the negative direction from zero.' Put your finger on 0, step left past -1, -2, and -3, and notice you STILL have 0.75 of a step left to walk—which carries you three-quarters of the way from -3 to -4. On a coordinate plane, always walk sideways first (x) and climb or descend second (y).",
    transfer: {
      setting: "Reading a harbor tide gauge",
      prompt:
        "A vertical harbor tide gauge marks 0 at mean low tide in quarter-foot ticks. At dawn, the water stands at -1.25 feet. Where does that mark sit on the gauge?",
      choices: [
        "One-quarter foot above -1, between 0 and -1",
        "One-quarter foot below -1, between -1 and -2",
        "One-quarter foot below -2, between -2 and -3",
      ],
      correct: 1,
    },
    show: {
      prompt:
        "Which pair of descriptions locates both -5/2 on a number line and (-1/2, 3 1/2) on a coordinate plane accurately?",
      choices: [
        "-5/2 lies between -1 and -2; (-1/2, 3 1/2) lies in Quadrant IV",
        "-5/2 lies between -2 and -3; (-1/2, 3 1/2) lies 3 1/2 units left and 1/2 unit up",
        "-5/2 lies halfway between -2 and -3; (-1/2, 3 1/2) lies 1/2 unit left and 3 1/2 units up",
      ],
      correct: 2,
      rubric: {
        what: "locating positive and negative rational numbers on number lines and in the coordinate plane",
        notYet:
          "Plots negative mixed numbers toward 0 (such as placing -2.5 between -1 and -2) or swaps horizontal and vertical coordinates.",
        partly:
          "Plots negative integers accurately, yet needs support subdividing negative intervals for fractions and decimals.",
        yes: "Plots positive and negative integers, fractions, and decimals accurately on horizontal lines, vertical lines, and all four quadrants.",
      },
    },
  },

  "ccss.math.6.ns.c.7a": {
    materials:
      "rational-number comparison strips, horizontal and vertical laminated number lines, and inequality symbol tiles",
    teach:
      "An inequality between two rational numbers is a direct statement about where they sit relative to each other on a number line. On a horizontal number line, a < b means a lies to the LEFT of b, and a > b means a lies to the RIGHT of b—regardless of whether the numbers are positive or negative. Because -8 sits to the left of -3, -8 < -3 and -3 > -8, even though 8 is larger than 3. On a vertical number line, greater values sit higher up, so -2 > -6.",
    guided: {
      prompt:
        "What does the inequality statement -9 < -4 say about the positions of -9 and -4 on a horizontal number line?",
      choices: [
        "-9 sits to the right of -4",
        "-9 sits closer to 0 than -4",
        "-9 sits to the left of -4",
      ],
      correct: 2,
      hint: "The less-than symbol points toward the number located farther left on a horizontal number line.",
    },
    practice: {
      prompt:
        "Compare -2.4 and -2.8 by picturing their locations on a horizontal number line. Which inequality and reason are true?",
      choices: [
        "-2.4 > -2.8, because -2.4 lies to the right of -2.8",
        "-2.4 < -2.8, because 4 is less than 8",
        "-2.4 = -2.8, because both lie between -2 and -3",
      ],
      correct: 0,
    },
    sort: {
      prompt:
        "Match each pair of rational numbers to the true inequality based on their relative positions on the number line.",
      pairs: [
        ["-5 and -1", "-5 < -1"],
        ["-0.3 and -0.9", "-0.3 > -0.9"],
        ["-3/4 and -1/4", "-3/4 < -1/4"],
        ["-6 and 2", "-6 < 2"],
      ],
    },
    check: {
      prompt:
        "List the four rational numbers -1.5, 0.2, -3/4, and -2.1 in order from least to greatest (left to right on the number line).",
      choices: [
        "-3/4, -1.5, -2.1, 0.2",
        "-2.1, -1.5, -3/4, 0.2",
        "0.2, -3/4, -1.5, -2.1",
      ],
      correct: 1,
    },
    reteach:
      "When comparing two negative numbers in mixed forms—like -5/2 and -1.8—convert both to decimals (-2.5 and -1.8) and sketch a quick line with 0 on the right. Walking left from 0, you pass -1.8 BEFORE you reach -2.5. That single sketch proves -2.5 sits farther left, so -2.5 < -1.8, keeping you from being tricked by comparing 2.5 and 1.8 without their signs.",
    transfer: {
      setting: "Reading an ocean depth chart",
      prompt:
        "A vertical depth chart marks Sensor X at -14.5 meters and Sensor Y at -9.2 meters. Because higher positions represent greater numbers, which comparison is accurate?",
      choices: [
        "-14.5 > -9.2 because Sensor X sits lower on the chart",
        "-9.2 < -14.5 because 9.2 is less than 14.5",
        "-9.2 > -14.5 because Sensor Y sits higher than Sensor X",
      ],
      correct: 2,
    },
    show: {
      prompt:
        "Which inequality comparing -5/2 and -1.8 is true and supported by number-line position?",
      choices: [
        "-5/2 < -1.8, because -2.5 lies to the left of -1.8 on the number line",
        "-5/2 > -1.8, because 2.5 is greater than 1.8",
        "-1.8 < -5/2, because -1.8 sits closer to 0 than -2.5",
      ],
      correct: 0,
      rubric: {
        what: "interpreting inequalities as relative position statements for rational numbers on a number line",
        notYet:
          "Compares negative rational numbers by digit size alone, placing -2.8 to the right of -2.4.",
        partly:
          "Orders negative integers accurately, yet needs support converting and ordering mixed negative fractions and decimals.",
        yes: "Interprets < and > as left/right (or lower/higher) number-line positions and orders positive and negative rational numbers accurately.",
      },
    },
  },

  "ccss.math.6.ns.c.7b": {
    materials:
      "real-world weather, elevation, and account-statement comparison cards, plus vertical number lines",
    teach:
      "Order statements with rational numbers describe concrete comparisons in everyday life: warmer versus colder temperatures, higher versus deeper elevations, or greater versus lower account balances. Writing -3°C > -7°C translates directly to '-3°C is warmer than -7°C' because -3 sits higher on the thermometer than -7. Similarly, comparing Death Valley (-282 ft) and New Orleans (-68 ft) with -282 < -68 tells you that Death Valley lies lower below sea level than New Orleans.",
    guided: {
      prompt:
        "One winter morning, Duluth recorded -14°C and Marquette recorded -9°C. Which inequality and explanation accurately compare the two temperatures?",
      choices: [
        "-9°C > -14°C, meaning Marquette was warmer than Duluth",
        "-14°C > -9°C, meaning Duluth was warmer than Marquette",
        "-9°C < -14°C, meaning Marquette was colder than Duluth",
      ],
      correct: 0,
      hint: "The warmer temperature sits higher on a vertical thermometer and farther right on a horizontal number line.",
    },
    practice: {
      prompt:
        "Diver A inspects a reef at -24.5 meters and Diver B hovers at -18.2 meters. Which order statement and meaning match their depths?",
      choices: [
        "-24.5 > -18.2, so Diver A is closer to the water's surface",
        "-24.5 < -18.2, so Diver A is deeper below sea level than Diver B",
        "-18.2 < -24.5, so Diver B is deeper below sea level than Diver A",
      ],
      correct: 1,
    },
    sort: {
      prompt:
        "Match each real-world comparison on the left to the mathematical order statement on the right.",
      pairs: [
        ["-2°C is warmer than -11°C", "-2 > -11"],
        ["A balance of -$45 is less than a balance of -$15", "-45 < -15"],
        ["An elevation of -120 m is lower than -35 m", "-120 < -35"],
        ["A gain of +$12 is greater than a loss of -$20", "12 > -20"],
      ],
    },
    check: {
      prompt:
        "Four cities post overnight lows: City P at -6.5°C, City Q at -1.2°C, City R at -8.4°C, and City S at +0.5°C. Order the cities from coldest to warmest.",
      choices: ["Q, P, R, S", "S, Q, P, R", "R, P, Q, S"],
      correct: 2,
    },
    reteach:
      "Always pair the inequality sign with the story's upward word: 'warmer,' 'higher,' or 'greater balance' always belongs to the GREATER number (closer to positive infinity), while 'colder,' 'deeper,' or 'lower balance' always belongs to the LESSER number (farther into the negatives). Reading -4.75 > -12.50 aloud as 'owing $4.75 leaves a better balance than owing $12.50' makes the sign's meaning unmistakable.",
    transfer: {
      setting: "Reviewing a lunch account",
      prompt:
        "On Monday, Maya's school lunch balance was -$12.50. By Wednesday, her balance was -$4.75. Which order statement accurately interprets her Wednesday balance?",
      choices: [
        "-4.75 > -12.50, meaning her Wednesday balance is greater and she owes less",
        "-12.50 > -4.75, meaning she had more money in the account on Monday",
        "-4.75 < -12.50, meaning her unpaid balance grew larger by Wednesday",
      ],
      correct: 0,
    },
    show: {
      prompt:
        "Two underwater volcanic vents sit at -415 meters (Vent Alpha) and -530 meters (Vent Beta). Write a true order statement and explain which vent lies closer to the ocean surface.",
      choices: [
        "-530 > -415, so Vent Beta sits closer to the ocean surface",
        "-415 > -530, so Vent Alpha sits higher and closer to the ocean surface",
        "-415 < -530, so Vent Alpha sits farther below the ocean surface",
      ],
      correct: 1,
      rubric: {
        what: "writing and explaining real-world order statements for signed rational numbers",
        notYet:
          "Reverses inequality direction in negative contexts, calling -14°C warmer than -9°C or -530 m higher than -415 m.",
        partly:
          "Writes the mathematical inequality accurately, yet needs prompting to connect it cleanly to words like warmer, deeper, or higher.",
        yes: "Writes accurate inequalities for real-world signed quantities and clearly explains what the order means in context.",
      },
    },
  },

  "ccss.math.6.ns.c.7c": {
    materials:
      "zero-centered distance rulers, absolute-value bar tiles | |, elevation cards, and dry-erase number lines",
    teach:
      "The absolute value of a rational number p, denoted |p|, measures its distance from 0 on the number line. Because a distance can never be negative, |p| is always nonnegative: |7| = 7, |-7| = 7, and |0| = 0. In real-world problems, absolute value gives the size or magnitude of a positive or negative quantity without its direction sign—for example, a bank balance of -$35 represents a debt of |-35| = $35, and a submarine at -180 feet sits at a depth of |-180| = 180 feet below sea level.",
    guided: {
      prompt:
        "A checking account displays a balance of -$42.50. What is |-42.50|, and what does that number tell you?",
      choices: [
        "-42.50, representing $42.50 available to spend",
        "42.50, representing a debt of $42.50 owed to the bank",
        "0, representing a cleared account balance",
      ],
      correct: 1,
      hint: "Absolute value drops the direction sign to report distance from zero—the dollar size of the debt.",
    },
    practice: {
      prompt:
        "Evaluate the expression |-9.4| + |3.6| by finding each distance from zero before adding.",
      choices: ["-5.8", "5.8", "13"],
      correct: 2,
    },
    sort: {
      prompt:
        "Match each absolute-value expression or distance description to its exact nonnegative value.",
      pairs: [
        ["|-14|", "14 units"],
        ["|0|", "0 units"],
        ["|-5/8|", "5/8 unit"],
        ["Distance from sea level at -27.5 meters", "27.5 meters"],
      ],
    },
    check: {
      prompt:
        "Which two distinct rational numbers both have an absolute value equal to 6.5?",
      choices: ["-6.5 and 6.5", "0 and 6.5", "-6.5 and -0.65"],
      correct: 0,
    },
    reteach:
      "Picture placing the 0-mark of a measuring tape directly on 0 on the number line and stretching it out to the number in question. Whether you stretch 9.4 units left to -9.4 or 9.4 units right to +9.4, the tape reads 9.4—never a negative length. Absolute-value bars are NOT 'take the opposite' signs: |+8| stays 8 (it does not flip to -8), because +8 is 8 units from zero.",
    transfer: {
      setting: "Monitoring a cold-storage lab",
      prompt:
        "Lab Freezer 1 stores samples at -18°C and Freezer 2 stores samples at -5°C. What does |-18| = 18 report to the lab technician about Freezer 1?",
      choices: [
        "Freezer 1 is 18°C warmer than 0°C",
        "Freezer 1 is 18°C away from 0°C",
        "Freezer 1 is 18°C warmer than Freezer 2",
      ],
      correct: 1,
    },
    show: {
      prompt:
        "A survey drone hovers at +65 meters above ground while a tunnel sensor sits at -65 meters below ground. Compare |+65| and |-65| and state what the comparison shows.",
      choices: [
        "|+65| > |-65| because positive numbers always have larger absolute values",
        "|-65| = -65, so the tunnel sensor sits 130 meters closer to ground level",
        "|+65| = |-65| = 65, so both instruments are exactly 65 meters from ground level",
      ],
      correct: 2,
      rubric: {
        what: "interpreting absolute value as distance from zero and as the magnitude of real-world signed quantities",
        notYet:
          "Treats absolute value as taking the opposite (writing |+6| = -6) or outputs negative values for absolute value.",
        partly:
          "Computes standalone absolute values accurately, yet needs support explaining magnitude in real-world contexts.",
        yes: "Evaluates absolute value accurately for positive, negative, and zero rational numbers and interprets it as magnitude in context.",
      },
    },
  },

  "ccss.math.6.ns.c.7d": {
    materials:
      "two-column order-versus-magnitude T-charts, signed debt and depth cards, and dry-erase number lines",
    teach:
      "On the negative side of the number line, statements about ORDER and statements about ABSOLUTE VALUE point in opposite directions! Moving farther left produces a LESSER number (lower value) even while its distance from zero—its MAGNITUDE—grows LARGER. For instance, an account balance of -$30 is less than a balance of -$20 (-30 < -20), yet |-30| > |-20| (30 > 20), which tells you a $30 debt is larger in size than a $20 debt. Always check whether a question asks 'Which value is greater?' (order) or 'Which amount is larger in size or farther from zero?' (magnitude).",
    guided: {
      prompt:
        "Account X has a balance of -$55 and Account Y has a balance of -$30. Which statement accurately separates order from debt size?",
      choices: [
        "-55 > -30, so Account X has both the greater balance and the larger debt",
        "-55 < -30 and |-55| < |-30|, so Account X has the smaller debt",
        "-55 < -30, yet |-55| > |-30|, so Account X has a lower balance and a larger debt",
      ],
      correct: 2,
      hint: "Compare -55 and -30 for number-line order first, then compare |-55| and |-30| for the dollar size owed.",
    },
    practice: {
      prompt:
        "A research submersible descends from -120 meters to -210 meters. How do its elevation and its distance from sea level change during the dive?",
      choices: [
        "Its elevation decreases (-210 < -120), while its distance from sea level increases (|-210| > |-120|)",
        "Both its elevation and its distance from sea level increase together",
        "Its elevation increases (-210 > -120), while its distance from sea level decreases",
      ],
      correct: 0,
    },
    sort: {
      prompt:
        "Sort each statement by whether it describes order on the number line or magnitude (absolute value).",
      pairs: [
        ["-40 < -15 because -40 sits farther left than -15", "Order on the number line"],
        ["|-40| > |-15| because a $40 debt is larger than a $15 debt", "Magnitude (absolute value)"],
        ["-2°C > -9°C because -2°C is warmer than -9°C", "Order on the number line"],
        ["|-9| > |-2| because -9°C is farther from freezing than -2°C", "Magnitude (absolute value)"],
      ],
    },
    check: {
      prompt:
        "Looking at -16°C and -6°C, a student argues: 'Since |-16| > |-6|, -16°C must be greater than -6°C.' Why does that reasoning fail to hold?",
      choices: [
        "Because |-16| is actually smaller than |-6|",
        "Because for negative numbers, a larger absolute value sits farther left of 0, making -16 < -6",
        "Because absolute values cannot be compared for negative temperatures",
      ],
      correct: 1,
    },
    reteach:
      "Make two separate columns before answering any negative comparison: Column 1 ('Order: which sits farther right?') has no bars, while Column 2 ('Size: which sits farther from 0?') wraps both numbers in absolute-value bars | |. For -12.5 and -4.2, Column 1 reads -12.5 < -4.2 (because -4.2 is farther right), while Column 2 reads |-12.5| > |-4.2| (because 12.5 > 4.2). Seeing both columns side by side keeps order and size cleanly separated.",
    transfer: {
      setting: "Calibrating science-lab scales",
      prompt:
        "Two digital lab scales show small errors relative to a standard mass: Scale A reads -0.8 gram off, and Scale B reads +0.3 gram off. Which scale is closer to the true mass (0 error), and why?",
      choices: [
        "Scale A, because -0.8 < +0.3 so its error number is smaller",
        "Both scales are equally accurate because one error is negative and one is positive",
        "Scale B, because |+0.3| < |-0.8| means its reading is closer to 0 error",
      ],
      correct: 2,
    },
    show: {
      prompt:
        "For the rational numbers -12.5 and -4.2, which pair of statements is simultaneously true?",
      choices: [
        "-12.5 < -4.2 and |-12.5| > |-4.2|",
        "-12.5 > -4.2 and |-12.5| > |-4.2|",
        "-12.5 < -4.2 and |-12.5| < |-4.2|",
      ],
      correct: 0,
      rubric: {
        what: "distinguishing comparisons of absolute value from statements about order for negative rational numbers",
        notYet:
          "Assumes that a larger absolute value always implies a greater number, writing -12.5 > -4.2.",
        partly:
          "Writes either the order statement or the absolute-value comparison accurately, yet conflates the two in real-world contexts.",
        yes: "Clearly separates number-line order from magnitude (absolute value) and explains why they reverse for negative rational numbers.",
      },
    },
  },

  "ccss.math.6.ns.c.8": {
    materials:
      "four-quadrant city-grid maps, colored route pins, coordinate distance checklists, and dry-erase boards",
    teach:
      "You can solve real-world map and geometry problems across all four quadrants by using coordinates and absolute value to compute distances between points aligned horizontally or vertically. First spot the shared coordinate: matching x-coordinates mean a vertical segment, and matching y-coordinates mean a horizontal segment. Next check the signs of the two differing coordinates: opposite signs mean the segment crosses an axis so you ADD their absolute values—(-5, 2) to (4, 2) is |-5| + |4| = 9 units—while matching signs mean both endpoints stay on the same side of the axis so you SUBTRACT their absolute values—(-5, -2) to (-5, -9) is |-9| - |-2| = 7 units.",
    guided: {
      prompt:
        "Use coordinates and absolute value to find the vertical distance between A(3, -8) and B(3, -2).",
      choices: ["6 units", "10 units", "5 units"],
      correct: 0,
      hint: "Both points share x = 3 and both y-coordinates are negative (same quadrant), so subtract |-2| from |-8|.",
    },
    practice: {
      prompt:
        "On a city coordinate grid where 1 unit equals 1 block, the public library is at (-7, 4) and the science museum is at (5, 4). How many blocks apart are the two buildings?",
      choices: ["2 blocks", "12 blocks", "16 blocks"],
      correct: 1,
    },
    sort: {
      prompt:
        "Compute the exact horizontal or vertical distance between each pair of aligned four-quadrant points.",
      pairs: [
        ["(-6, 5) and (6, 5)", "12 units"],
        ["(-4, -3) and (-4, -11)", "8 units"],
        ["(2, -7) and (2, 4)", "11 units"],
        ["(9, -1) and (2, -1)", "7 units"],
      ],
    },
    check: {
      prompt:
        "A trail walker hikes straight east from (-4, -3) to (5, -3), then turns straight north and hikes to (5, 6). What total distance in grid units did the walker cover?",
      choices: ["4 units", "9 units", "18 units"],
      correct: 2,
    },
    reteach:
      "Ask one decisive question about the differing coordinates: 'Did we cross zero?' If one coordinate is negative and the other is positive (like -7 and +5), your path crosses the axis, so combine both trips to zero: 7 + 5 = 12 units. If both coordinates share the same sign (like -8 and -2), your path never touches zero, so find the gap between their distances from zero: 8 - 2 = 6 units.",
    transfer: {
      setting: "Charting a school campus map",
      prompt:
        "On a campus grid where 1 grid unit equals 25 yards, the gym entrance sits at (-3, -6) and the auditorium entrance sits at (-3, 2). How many yards separate the two entrances?",
      choices: ["200 yards", "100 yards", "150 yards"],
      correct: 0,
    },
    show: {
      prompt:
        "Point K is plotted at (-2, 5). Point L shares the same x-coordinate as K and lies 9 units directly below K. What are the coordinates and quadrant of point L?",
      choices: [
        "(-2, 14) in Quadrant II",
        "(-2, -4) in Quadrant III",
        "(-11, 5) in Quadrant II",
      ],
      correct: 1,
      rubric: {
        what: "graphing in all four quadrants and finding horizontal and vertical distances using coordinates and absolute value",
        notYet:
          "Subtracts absolute values when a segment crosses an axis, adds them when points share a quadrant, or alters the unintended coordinate.",
        partly:
          "Finds single-segment distances accurately, yet needs prompting on multi-leg routes, map scale factors, or finding an endpoint from a distance.",
        yes: "Uses coordinates and absolute value accurately across all four quadrants to compute aligned distances, multi-step routes, and missing endpoints.",
      },
    },
  },

  // =========================================================================
  // RATIOS AND PROPORTIONAL RELATIONSHIPS (6 skills)
  // =========================================================================

  "ccss.math.6.rp.a.1": {
    materials:
      "two-color counter sets, ratio language sentence frames ('for every', 'for each'), and tape-diagram strips",
    teach:
      "A ratio describes a multiplicative relationship between two quantities using language such as 'for every,' 'for each,' or 'to,' written a : b or a to b. Order is nonnegotiable: if an orchestra has 12 violins and 8 cellos, the ratio of violins to cellos is 12 : 8, which simplifies by dividing both parts by 4 to 3 : 2 ('3 violins for every 2 cellos'), while cellos to violins is 2 : 3. Always notice whether a ratio is part-to-part (violins to cellos, 3 : 2) or part-to-whole (violins to all 20 string instruments, 12 : 20 = 3 : 5).",
    guided: {
      prompt:
        "A robotics storage bin contains 15 aluminum brackets and 10 steel bolts. Which statement accurately describes the ratio of brackets to bolts in simplest form?",
      choices: [
        "2 aluminum brackets for every 3 steel bolts",
        "3 aluminum brackets for every 2 steel bolts",
        "3 aluminum brackets for every 5 steel bolts",
      ],
      correct: 1,
      hint: "Keep brackets first and bolts second (15 : 10), then divide both numbers by their greatest common factor, 5.",
    },
    practice: {
      prompt:
        "An art case holds 9 watercolor brushes and 6 acrylic brushes (15 brushes altogether). What is the part-to-whole ratio of acrylic brushes to all brushes in simplest form?",
      choices: ["3 : 2", "2 : 3", "2 : 5"],
      correct: 2,
    },
    sort: {
      prompt:
        "A fruit basket holds 8 apples and 12 oranges (20 pieces of fruit total). Match each comparison to its exact simplified ratio.",
      pairs: [
        ["Apples to oranges (part-to-part)", "2 : 3"],
        ["Oranges to apples (part-to-part)", "3 : 2"],
        ["Apples to total fruit (part-to-whole)", "2 : 5"],
        ["Oranges to total fruit (part-to-whole)", "3 : 5"],
      ],
    },
    check: {
      prompt:
        "A paint formula blends 4 parts blue pigment with 3 parts yellow pigment to produce teal. Which ratio statement accurately describes the formula?",
      choices: [
        "For every 4 parts blue, there are 3 parts yellow, making 7 parts teal",
        "For every 4 parts yellow, there are 3 parts blue, making 7 parts teal",
        "For every 4 parts blue, there are 3 parts total teal",
      ],
      correct: 0,
    },
    reteach:
      "Write the two category labels directly above the numbers before writing a colon—like 'ferns : succulents = 18 : 24.' Keeping labels glued to the numbers stops you from reversing the order when simplifying. Whenever a question asks for a part-to-whole ratio, add the parts first to build the 'total' column (18 + 24 = 42), and then simplify the pair by dividing both numbers by the same common factor.",
    transfer: {
      setting: "Tallying a school election",
      prompt:
        "In a middle-school council vote, Candidate A earned 42 votes and Candidate B earned 28 votes. Which ratio sentence accurately summarizes the result in simplest form?",
      choices: [
        "Candidate A received 2 votes for every 3 votes Candidate B received",
        "Candidate A received 3 votes for every 2 votes Candidate B received",
        "Candidate A received 3 votes for every 5 votes Candidate B received",
      ],
      correct: 1,
    },
    show: {
      prompt:
        "A school greenhouse cares for 18 fern pots and 24 succulent pots. Which choice states both the simplified ratio of ferns to succulents and the simplified ratio of succulents to all pots?",
      choices: [
        "Ferns to succulents is 4 : 3; succulents to total is 4 : 7",
        "Ferns to succulents is 3 : 4; succulents to total is 3 : 7",
        "Ferns to succulents is 3 : 4; succulents to total is 4 : 7",
      ],
      correct: 2,
      rubric: {
        what: "describing part-to-part and part-to-whole relationships with accurate ratio language and order",
        notYet:
          "Reverses the order of the two quantities in a ratio or writes a part-to-part ratio when a part-to-whole comparison is requested.",
        partly:
          "Writes unsimplified part-to-part ratios accurately, yet needs prompting to simplify or include the total for part-to-whole statements.",
        yes: "Uses ratio language ('for every', 'for each') accurately, preserves quantity order, simplifies ratios, and distinguishes part-to-part from part-to-whole comparisons.",
      },
    },
  },

  "ccss.math.6.rp.a.2": {
    materials:
      "double number lines, grocery unit-price shelf tags, rate-division templates, and dry-erase boards",
    teach:
      "A unit rate tells how much of the first quantity corresponds to exactly 1 unit of the second quantity, expressed with the word 'per.' For any ratio a : b with b not zero, compute the unit rate by dividing a / b. For example, if a bakery sells 6 muffins for $15, dividing 15 ÷ 6 gives $2.50 per muffin—the price for 1 muffin. Keeping the units attached shows which number goes in the numerator: 'dollars per muffin' divides dollars by muffins, while 'muffins per dollar' divides muffins by dollars (6 ÷ 15 = 0.4 muffin per dollar).",
    guided: {
      prompt:
        "A bread recipe uses 12 cups of flour to bake 4 identical loaves. What is the unit rate of flour per loaf?",
      choices: [
        "1/3 cup of flour per loaf",
        "8 cups of flour per loaf",
        "3 cups of flour per loaf",
      ],
      correct: 2,
      hint: "To find cups per 1 loaf, divide the total cups of flour (12) by the number of loaves (4).",
    },
    practice: {
      prompt:
        "A produce stand sells a 5-pound bag of apples for $9.25. What is the unit price in dollars per pound?",
      choices: [
        "$1.85 per pound",
        "$4.25 per pound",
        "$0.54 per pound",
      ],
      correct: 0,
    },
    sort: {
      prompt:
        "Compute the unit rate for each real-world ratio and match it to its exact 'per 1' rate.",
      pairs: [
        ["270 miles driven in 4.5 hours", "60 miles per hour"],
        ["$42 paid for 6 movie tickets", "$7 per ticket"],
        ["96 pages printed in 8 minutes", "12 pages per minute"],
        ["15 ounces of granola for 6 servings", "2.5 ounces per serving"],
      ],
    },
    check: {
      prompt:
        "Brand X sells 8 reusable water bottles for $18.00, while Brand Y sells 12 identical bottles for $25.80. Which brand offers the lower unit price, and what is it?",
      choices: [
        "Brand X, at $2.25 per bottle",
        "Brand Y, at $2.15 per bottle",
        "Brand X, at $2.05 per bottle",
      ],
      correct: 1,
    },
    reteach:
      "Read the word 'per' as a fraction bar—it literally means 'divided by.' When a question asks for 'kilowatt-hours per day,' set up the fraction (kilowatt-hours) / (days) before plugging in a single digit: 315 / 14 = 22.5 kilowatt-hours per day. Checking by multiplying back—22.5 × 14 = 315—confirms that you divided in the right order and did not flip numerator and denominator.",
    transfer: {
      setting: "At a cross-country practice",
      prompt:
        "A distance runner covers 14 kilometers in 70 minutes at a steady pace. What are both unit rates—kilometers per minute and minutes per kilometer?",
      choices: [
        "5 kilometers per minute and 0.2 minute per kilometer",
        "7 kilometers per minute and 10 minutes per kilometer",
        "0.2 kilometer per minute and 5 minutes per kilometer",
      ],
      correct: 2,
    },
    show: {
      prompt:
        "A school solar array produces 315 kilowatt-hours of electricity over 14 days of steady sunshine. What is its unit rate in kilowatt-hours per day?",
      choices: [
        "22.5 kilowatt-hours per day",
        "21.5 kilowatt-hours per day",
        "23.5 kilowatt-hours per day",
      ],
      correct: 0,
      rubric: {
        what: "computing unit rates a/b from ratios a:b and expressing them with accurate 'per' language",
        notYet:
          "Subtracts the two quantities instead of dividing or divides in the reverse order of the requested 'per' unit.",
        partly:
          "Finds whole-number unit rates accurately, yet needs prompting with decimal division or choosing between complementary unit rates.",
        yes: "Computes exact whole-number and decimal unit rates in the requested direction and uses them to compare rates in context.",
      },
    },
  },

  "ccss.math.6.rp.a.3": {
    materials:
      "tape-diagram strips, double number lines, constant-rate tables, and dry-erase boards",
    teach:
      "Ratio and rate reasoning solves real-world recipe, pricing, and constant-speed problems through four aligned models: tape diagrams, double number lines, ratio tables, and unit-rate equations. If a trail mix blends 3 cups of oats with 2 cups of cranberries to make 35 total cups, a tape diagram has 3 + 2 = 5 equal boxes summing to 35, so each box holds 7 cups—yielding 21 cups of oats and 14 cups of cranberries. For a constant-rate problem—such as a train covering 195 miles in 3 hours—find the unit rate (65 miles per hour) and multiply by any target time (65 × 7 = 455 miles in 7 hours).",
    guided: {
      prompt:
        "A punch recipe mixes 4 cups of pineapple juice with 3 cups of ginger ale. Using a 7-part tape diagram, how many cups of pineapple juice are needed to make 42 cups of punch?",
      choices: ["24 cups", "18 cups", "28 cups"],
      correct: 0,
      hint: "Divide the total 42 cups equally across 4 + 3 = 7 parts to find 1 part, then multiply by 4 parts for pineapple juice.",
    },
    practice: {
      prompt:
        "A freight train travels 228 miles in 4 hours at a constant speed. At that same constant rate, how many miles does it travel in 7 hours?",
      choices: ["342 miles", "399 miles", "456 miles"],
      correct: 1,
    },
    sort: {
      prompt:
        "Solve each ratio or constant-rate problem using a table, tape diagram, or unit rate and match it to its answer.",
      pairs: [
        ["3 notebooks cost $7.50 → Cost of 8 notebooks", "$20.00"],
        ["Paint ratio 2 red : 5 white → White needed with 12 red", "30 cups"],
        ["Cyclist rides 45 miles in 3 hours → Miles in 5 hours", "75 miles"],
        ["Tape diagram 3 : 4 totaling 56 items → Smaller part", "24 items"],
      ],
    },
    check: {
      prompt:
        "A grounds crew spreads 15 bags of mulch in 2.5 hours at a steady work rate. How many hours will they need to spread 42 bags at that same rate?",
      choices: ["5.5 hours", "6.5 hours", "7 hours"],
      correct: 2,
    },
    reteach:
      "When a direct whole-number multiplier is not obvious—like scaling 4 hours up to 9 hours—build a stepping-stone column for 1 unit in the middle of your ratio table: divide both entries by 4 to reach 1 hour ($130 ÷ 4 = $32.50 per hour), and then multiply both entries by 9 ($32.50 × 9 = $292.50). Passing through 1 works on every single constant-rate problem without exception.",
    transfer: {
      setting: "Scaling a kitchen soup batch",
      prompt:
        "A chef's soup base combines 5 quarts of vegetable broth with 2 quarts of tomato puree. To prepare 63 quarts of soup base in the same ratio, how many quarts of each ingredient are needed?",
      choices: [
        "45 quarts of broth and 18 quarts of tomato puree",
        "35 quarts of broth and 28 quarts of tomato puree",
        "40 quarts of broth and 23 quarts of tomato puree",
      ],
      correct: 0,
    },
    show: {
      prompt:
        "On a double number line for music lessons, 4 hours of instruction cost $130. At that same constant rate, what is the cost for 9 hours of instruction?",
      choices: ["$260.00", "$292.50", "$295.00"],
      correct: 1,
      rubric: {
        what: "solving real-world ratio and constant-rate problems with tables, tape diagrams, double number lines, and unit rates",
        notYet:
          "Uses additive jumps instead of multiplicative scaling or skips dividing by the total number of tape-diagram parts.",
        partly:
          "Solves whole-number scaling problems accurately, yet needs support passing through a unit rate for non-multiple targets.",
        yes: "Selects and applies tape diagrams, double number lines, tables, and unit rates accurately across recipe, pricing, and constant-rate problems.",
      },
    },
  },

  "ccss.math.6.rp.a.3a": {
    materials:
      "equivalent-ratio tables, Quadrant I coordinate grids, straightedges, and mixture comparison cards",
    teach:
      "Every row in a ratio table is formed by multiplying or dividing BOTH columns by the same positive factor—never by adding the same amount to each column! Scaling 3 : 5 by 2, 3, and 4 produces (3, 5), (6, 10), (9, 15), and (12, 20); plotting those ordered pairs on the coordinate plane creates points lying along one straight ray starting at the origin (0, 0). Ratio tables also let you compare two different ratios cleanly by scaling both tables until one column matches—for example, comparing 2 : 5 and 3 : 7 at 6 concentrate shows 6 : 15 versus 6 : 14, proving 3 : 7 is more concentrated.",
    guided: {
      prompt:
        "A berry-smoothie ratio table lists equivalent pairs (4 cups berries, 6 cups yogurt), (8, 12), (10, ?), and (16, 24). What number replaces the question mark?",
      choices: ["14", "15", "18"],
      correct: 1,
      hint: "Simplify 4 : 6 to 2 : 3 first, then multiply both parts by 5 so the berries column reaches 10.",
    },
    practice: {
      prompt:
        "All ordered pairs from the equivalent ratio table (2, 7), (4, 14), (6, 21), and (8, 28) are plotted on a coordinate plane. What geometric pattern do these points form?",
      choices: [
        "A curved arc that bends steeper to the right",
        "A straight line that crosses the vertical axis at (0, 5)",
        "A straight line starting at the origin (0, 0)",
      ],
      correct: 2,
    },
    sort: {
      prompt:
        "Match each starting ratio and scaling step to the equivalent entry belonging in the same ratio table.",
      pairs: [
        ["3 : 8 scaled by 4", "12 : 32"],
        ["5 : 6 scaled by 7", "35 : 42"],
        ["18 : 24 divided by 6", "3 : 4"],
        ["4 : 9 scaled by 5", "20 : 45"],
      ],
    },
    check: {
      prompt:
        "Mix A uses 3 drops of blue dye for every 4 drops of white paint, while Mix B uses 4 drops of blue dye for every 5 drops of white paint. Scale both tables to 20 drops of white paint to tell which mix is darker blue.",
      choices: [
        "Mix B is darker blue (16 blue : 20 white vs. 15 blue : 20 white)",
        "Mix A is darker blue because it uses fewer white drops per batch",
        "Both mixes match in shade because each adds 1 drop from blue to white",
      ],
      correct: 0,
    },
    reteach:
      "Think of comparing two mixtures like running a fair science experiment: you can only compare flavor or color fairly once one ingredient is held EQUAL. Find a common multiple for one column—such as scaling 2 scoops : 5 cups and 3 scoops : 8 cups both to 6 scoops (6 : 15 versus 6 : 16). Holding scoops equal makes the comparison instant: the mixture with LESS water (15 cups instead of 16) tastes stronger.",
    transfer: {
      setting: "Comparing two lemonade recipes",
      prompt:
        "Stand 1 mixes 2 scoops of lemon mix into 5 cups of water, and Stand 2 mixes 3 scoops into 8 cups of water. Using ratio tables matched at 6 scoops, which stand serves stronger lemonade?",
      choices: [
        "Stand 2, because 3 scoops is greater than 2 scoops",
        "Stand 1, because at 6 scoops it uses 15 cups of water compared with 16 cups for Stand 2",
        "Both are equally strong because Stand 2 adds 1 scoop and 3 cups",
      ],
      correct: 1,
    },
    show: {
      prompt:
        "A ratio table begins with (5, 8). One student adds 2 to both values to write (7, 10), while another multiplies both by 3 to write (15, 24). Which pair preserves equivalence and lies on the same ray from (0, 0)?",
      choices: [
        "(7, 10), because adding the same amount keeps ratios equal",
        "Both (7, 10) and (15, 24) lie on the exact same line through (0, 0)",
        "(15, 24), because equivalent ratios scale both quantities by the same nonzero factor",
      ],
      correct: 2,
      rubric: {
        what: "completing equivalent ratio tables, plotting ratio pairs on the coordinate plane, and comparing ratios with tables",
        notYet:
          "Adds a constant to both columns of a ratio table instead of multiplying or compares only one column without matching the other.",
        partly:
          "Extends tables by doubling accurately, yet needs support simplifying to an intermediate pair or comparing two different ratios.",
        yes: "Builds equivalent ratio tables multiplicatively, connects plotted pairs to straight rays through (0, 0), and compares ratios cleanly by matching a column.",
      },
    },
  },

  "ccss.math.6.rp.a.3c": {
    materials:
      "10-by-10 hundred-grid mats, percent double number lines (0% to 100%), and benchmark percent cards",
    teach:
      "A percent is simply a rate per 100: writing 35% means 35 out of every 100, or the ratio 35 : 100. To find a percent of a whole quantity, multiply the whole by the rate per hundred—so 30% of 80 is (30 / 100) × 80 = 24. When you know a PART and its PERCENT and need the WHOLE, scale on a double number line or ratio table to 100%: if 18 choir members are 45% of the choir, dividing by 9 shows 5% = 2 members, and multiplying by 20 gives 100% = 40 members.",
    guided: {
      prompt:
        "Find 35% of 60 by treating 35% as a rate per 100 (or combining 10% and 5% benchmarks).",
      choices: ["25", "18", "21"],
      correct: 2,
      hint: "Find 10% of 60 (which is 6), triple it for 30% (18), add half of 10% for 5% (3), or compute (35 / 100) × 60.",
    },
    practice: {
      prompt:
        "Twenty-four students joined the robotics club, representing 40% of the entire sixth grade. How many students are in the sixth grade?",
      choices: ["60 students", "9.6 students", "64 students"],
      correct: 0,
    },
    sort: {
      prompt:
        "Solve each percent-of-a-quantity or find-the-whole problem and match it to its exact answer.",
      pairs: [
        ["25% of 84", "21"],
        ["15% of 200", "30"],
        ["12 is 20% of what whole?", "60"],
        ["36 is 75% of what whole?", "48"],
      ],
    },
    check: {
      prompt:
        "A backpack regularly sells for $50 and is marked 18% off. What is the dollar discount, and what is the sale price?",
      choices: [
        "$18.00 discount; $32.00 sale price",
        "$9.00 discount; $41.00 sale price",
        "$9.00 discount; $59.00 sale price",
      ],
      correct: 1,
    },
    reteach:
      "Draw a double number line with dollars or items on top and percents (0% to 100%) underneath. Always mark what you know directly above its matching percent: if $420 sits above 60%, never multiply 420 by 0.60—you are trying to WALK UP to 100%! Divide both 420 and 60% by 6 to land on 10% = $70, then multiply by 10 to reach 100% = $700. Checking 60% of 700 = 420 guarantees you found the whole rather than a smaller piece.",
    transfer: {
      setting: "Tracking a library fundraiser",
      prompt:
        "A middle-school library drive has collected $420 so far, which is 60% of its total goal. What is the full fundraising goal?",
      choices: ["$252", "$600", "$700"],
      correct: 2,
    },
    show: {
      prompt:
        "Park volunteers planted 80 saplings, and 68 of them survived their first winter. What percent of the saplings survived?",
      choices: ["85%", "68%", "88%"],
      correct: 0,
      rubric: {
        what: "finding a percent of a quantity, finding the whole from a part and percent, and writing part-to-whole ratios as percents",
        notYet:
          "Treats the raw count as a percent directly or multiplies the part by the percent when asked to find the whole.",
        partly:
          "Calculates benchmark percents of a whole accurately, yet needs a double number line to find the whole from a part and percent.",
        yes: "Uses rates per 100 and double number lines accurately to find parts, percents, and wholes in mathematical and real-world problems.",
      },
    },
  },

  "ccss.math.6.rp.a.3d": {
    materials:
      "customary and metric unit-equivalence reference charts, fraction cancellation cards, and dry-erase boards",
    teach:
      "Unit conversion is ratio reasoning in action: multiply by a conversion ratio equal to 1 whose denominator matches the starting unit so that unit cancels and the target unit remains. Converting 5.5 feet to inches uses 5.5 ft × (12 in / 1 ft) = 66 in, while converting 28 cups to gallons uses 28 cups × (1 gal / 16 cups) = 1.75 gal. Always run a quick direction check: switching to a smaller unit (feet to inches) requires MORE units, whereas switching to a larger unit (milliliters to liters) produces FEWER units.",
    guided: {
      prompt:
        "Convert 4.5 yards to feet using the unit conversion ratio 3 feet / 1 yard.",
      choices: ["13.5 feet", "1.5 feet", "54 feet"],
      correct: 0,
      hint: "Because 1 yard equals 3 feet, yards cancel when you multiply 4.5 yd × (3 ft / 1 yd).",
    },
    practice: {
      prompt:
        "A camping jug holds 3,600 milliliters of water. Using 1 liter = 1,000 milliliters, how many liters does the jug hold?",
      choices: ["36 liters", "3.6 liters", "360 liters"],
      correct: 1,
    },
    sort: {
      prompt:
        "Use ratio reasoning and unit cancellation to match each measurement to its equivalent converted value.",
      pairs: [
        ["72 inches to feet (12 in = 1 ft)", "6 feet"],
        ["3.5 pounds to ounces (16 oz = 1 lb)", "56 ounces"],
        ["2.4 kilometers to meters (1,000 m = 1 km)", "2,400 meters"],
        ["20 quarts to gallons (4 qt = 1 gal)", "5 gallons"],
      ],
    },
    check: {
      prompt:
        "A science supply jar contains 2.5 kilograms of baking soda, and each lab group needs 125 grams (1 kg = 1,000 g). How many lab groups can the jar supply?",
      choices: ["2 groups", "50 groups", "20 groups"],
      correct: 2,
    },
    reteach:
      "Write every unit explicitly inside the calculation and cross out matching units top-to-bottom like common factors: 108 in × (1 ft / 12 in) × (1 yd / 3 ft). Watching 'in' cancel 'in' and 'ft' cancel 'ft' tells you immediately whether to multiply or divide—if the unit you want to eliminate sits on top TWICE instead of canceling, simply flip the conversion ratio upside down.",
    transfer: {
      setting: "At an indoor track meet",
      prompt:
        "One lap around an indoor oval is 200 meters, and 1 kilometer equals 1,000 meters. If an athlete runs 15 laps, how many kilometers did the athlete run?",
      choices: [
        "3 kilometers",
        "30 kilometers",
        "0.3 kilometer",
      ],
      correct: 0,
    },
    show: {
      prompt:
        "A strip of oak trim measures 108 inches long (12 inches = 1 foot, 3 feet = 1 yard). Convert 108 inches into yards using ratio reasoning.",
      choices: ["9 yards", "3 yards", "36 yards"],
      correct: 1,
      rubric: {
        what: "converting measurement units using conversion ratios and tracking unit cancellation",
        notYet:
          "Multiplies when switching to a larger unit or divides when switching to a smaller unit, ignoring unit cancellation.",
        partly:
          "Completes single-step unit conversions accurately, yet needs support on multi-step chains or decimal metric shifts.",
        yes: "Sets up conversion ratios so starting units cancel cleanly and solves single- and multi-step customary and metric conversion problems accurately.",
      },
    },
  },

  // =========================================================================
  // STATISTICS AND PROBABILITY (8 skills)
  // =========================================================================

  "ccss.math.6.sp.a.1": {
    materials:
      "statistical versus non-statistical question sorting cards, class survey strips, and dry-erase boards",
    teach:
      "A statistical question is one that anticipates VARIABILITY in the data you will collect to answer it—different people, trials, or days are expected to produce different answers. 'How old am I?' is not a statistical question because it has one fixed answer, whereas 'How old are the students in my school?' is statistical because ages vary across the student body. Remember that a big number alone does not make a question statistical: 'How many seats are in our auditorium?' asks for one single fixed number, not a distribution of varying data.",
    guided: {
      prompt:
        "Which of these three questions is a statistical question because it anticipates variability in the data collected?",
      choices: [
        "How many minutes long is today's first-period class?",
        "How many minutes do sixth graders at our school spend commuting each morning?",
        "In what year was our middle school building constructed?",
      ],
      correct: 1,
      hint: "Choose the question whose answer requires gathering measurements from many individuals whose responses will vary.",
    },
    practice: {
      prompt:
        "Why is 'How many books are currently checked out from the city library?' NOT a statistical question?",
      choices: [
        "Because it involves a large number that takes time to count",
        "Because library books are physical objects rather than measurements",
        "Because it has one single fixed answer and does not anticipate variability in data",
      ],
      correct: 2,
    },
    sort: {
      prompt:
        "Sort each question by whether it is a statistical question (anticipates variability) or a non-statistical question (one fixed answer).",
      pairs: [
        ["How many hours of sleep did each sixth grader get last night?", "Statistical question"],
        ["What is the height of the tallest redwood tree in California?", "Non-statistical question"],
        ["How many text messages per day do middle-school students typically send?", "Statistical question"],
        ["How many ounces are in one pound?", "Non-statistical question"],
      ],
    },
    check: {
      prompt:
        "A student wants to revise the non-statistical question 'How tall is Marcus?' into a statistical question. Which revision succeeds?",
      choices: [
        "How tall are the players on the sixth-grade basketball roster?",
        "How tall is Marcus measured in centimeters instead of inches?",
        "How tall was Marcus on the morning of his twelfth birthday?",
      ],
      correct: 0,
    },
    reteach:
      "Run a quick one-second test on any question: picture asking it and writing the answers on a sheet of paper. If your sheet holds just ONE single fact (like '1998' or '450 seats'), the question is non-statistical. If your sheet fills up with a list of differing responses that you could plot on a dot plot or histogram (like commute times across 30 students or weekly rainfall across 12 spring weeks), the question is statistical.",
    transfer: {
      setting: "At a school weather station",
      prompt:
        "A science club mounts a rain gauge on the school roof. Which investigation question is statistical and requires tracking variable measurements over time?",
      choices: [
        "How many millimeters of rain fell during yesterday's noon storm?",
        "How many millimeters of rain fall each week at our school during spring?",
        "What is the maximum capacity in millimeters of the roof rain gauge?",
      ],
      correct: 1,
    },
    show: {
      prompt:
        "A classmate argues that 'What is the population of Texas?' is statistical because it is a huge number, while 'What are the populations of all 50 U.S. state capitals?' is not. Which correction accurately applies variability?",
      choices: [
        "Both questions are statistical because populations are measured in millions",
        "Neither question is statistical because population figures can be checked online",
        "Asking about all 50 state capitals is statistical because the values vary, while Texas's population alone is a single fixed value",
      ],
      correct: 2,
      rubric: {
        what: "distinguishing statistical questions from non-statistical questions based on anticipated data variability",
        notYet:
          "Classifies any question with a numerical answer or large value as statistical without checking for variability across observations.",
        partly:
          "Identifies clear survey questions as statistical, yet struggles with single-value measurement questions or revising a non-statistical question.",
        yes: "Consistently distinguishes statistical from non-statistical questions by variability and revises single-answer questions into statistical ones.",
      },
    },
  },

  "ccss.math.6.sp.a.2": {
    materials:
      "printed dot plots and histograms (symmetric, skewed, clustered, with outliers), shape-feature cards, and highlighters",
    teach:
      "Data collected to answer a statistical question form a distribution described by three essential traits: center (where typical values balance or cluster), spread (how widely the observations stretch across the scale), and overall shape (symmetric, skewed right or left with a long tail, clustered into peaks, or broken by gaps and outliers). For instance, quiz scores clustering tightly around 84 from 76 to 92 with balanced tails show center near 84, narrow spread, and symmetric shape; adding a lone score of 25 adds a low outlier and creates a left-skewed tail.",
    guided: {
      prompt:
        "A dot plot of 20 sixth-grade standing-jump distances shows dots clustered evenly around 145 cm, stretching from 130 cm to 160 cm, with matching tails and no gaps. Which description fits its center, spread, and shape?",
      choices: [
        "Center near 130 cm, spread of 145 cm, skewed right",
        "Center near 160 cm, spread of 15 cm, bimodal with a wide gap",
        "Center near 145 cm, spread from 130 to 160 cm (30 cm), roughly symmetric",
      ],
      correct: 2,
      hint: "Identify the middle value where dots balance, subtract minimum from maximum for spread, and note how both halves match.",
    },
    practice: {
      prompt:
        "A histogram of student morning commute times has its tallest bars between 5 and 15 minutes and a long, thin tail extending out to 55 minutes. How should this shape be described?",
      choices: [
        "Skewed right, because the long tail stretches toward higher values on the right",
        "Skewed left, because the tallest bars sit on the left side",
        "Uniform, because every interval holds the exact same number of students",
      ],
      correct: 0,
    },
    sort: {
      prompt:
        "Match each visual feature observed on a dot plot or histogram to its standard statistical name.",
      pairs: [
        ["A single value standing far apart from the main data cluster", "Outlier"],
        ["Left and right halves roughly mirror each other around the middle", "Symmetric shape"],
        ["An empty stretch along the number line with zero observations", "Gap"],
        ["Two distinct mounds of densely packed observations", "Two clusters (peaks)"],
      ],
    },
    check: {
      prompt:
        "Class A's nightly reading times stretch tightly from 22 to 34 minutes (centered near 28), while Class B's stretch from 5 to 55 minutes (also centered near 28). How do the two distributions compare?",
      choices: [
        "Class A has a higher center and wider spread than Class B",
        "Both classes share a center near 28 minutes, but Class B has a much wider spread",
        "Both distributions are identical because they share the same center",
      ],
      correct: 1,
    },
    reteach:
      "Remember skewness by following the TAIL, not the peak: imagine the graph is a playground slide—whichever side has the long, stretched-out tail pointing down is the direction of the skew! A long tail trailing off toward high numbers on the right means skewed RIGHT; a long tail trailing off toward low numbers on the left means skewed LEFT. Always check all three pillars—center, spread, and shape—so no distribution is described by just one number.",
    transfer: {
      setting: "Reviewing battery-life tests",
      prompt:
        "An electronics lab plots battery runtimes for 25 tablets: 24 tablets cluster between 10 and 13 hours, zero tablets fall between 4 and 9 hours, and 1 faulty unit dies at 3 hours. Which description captures the distribution accurately?",
      choices: [
        "Symmetric distribution centered at 8 hours with no unusual observations",
        "Skewed right with a high outlier at 13 hours",
        "Clustered from 10 to 13 hours with a gap and a low outlier at 3 hours",
      ],
      correct: 2,
    },
    show: {
      prompt:
        "A dot plot of veterinary pet weights (in pounds) shows one cluster at 8–12 lb and a second cluster at 50–65 lb, with an empty gap from 15 to 45 lb. Why would reporting a single center number near 30 lb alone be misleading?",
      choices: [
        "Two distinct clusters separated by a wide gap mean a single middle value falls where no data sit",
        "The spread is zero because every pet falls inside one of the two clusters",
        "All observations must be outliers because the dot plot is not symmetric",
      ],
      correct: 0,
      rubric: {
        what: "describing data distributions by center, spread, and overall shape including peaks, gaps, skewness, and outliers",
        notYet:
          "Describes a graph by citing only one bar or dot, or names skewness after the tallest peak instead of the stretched tail.",
        partly:
          "Identifies approximate center and overall range, yet omits shape features such as skewness, gaps, clusters, or outliers.",
        yes: "Integrates center, spread, and overall shape—accurately naming symmetry, skewness direction, clusters, gaps, and outliers in context.",
      },
    },
  },

  "ccss.math.6.sp.a.3": {
    materials:
      "paired comparison dot plots with identical centers and differing spreads, center/spread sorting mats, and dry-erase boards",
    teach:
      "A single distribution requires two distinct types of summary numbers because each answers a different question. A measure of CENTER—such as the mean or median—summarizes all values in a data set with a single typical or balancing number. A measure of VARIATION (spread)—such as range, interquartile range (IQR), or mean absolute deviation (MAD)—tells how much the observations vary around that center. Two archery teams can share the exact same mean score of 75, yet scores of {73, 74, 75, 76, 77} have tiny variation while scores of {45, 60, 75, 90, 105} have wide variation.",
    guided: {
      prompt:
        "Two sixth-grade archery squads both have a mean score of 80 points. Squad 1 has a mean absolute deviation (MAD) of 2.5 points, while Squad 2 has a MAD of 11.4 points. What does comparing their MADs tell you?",
      choices: [
        "Squad 1's scores are much more consistent and clustered near 80 than Squad 2's",
        "Squad 2 scored higher on average because 11.4 is greater than 2.5",
        "Squad 1 must contain fewer archers than Squad 2",
      ],
      correct: 0,
      hint: "A smaller measure of variation means individual observations stay closer to the center.",
    },
    practice: {
      prompt:
        "Which of the following statistics is a measure of variation (spread) rather than a measure of center?",
      choices: [
        "Median of 18 minutes",
        "Interquartile range (IQR) of 6 minutes",
        "Mean of 19.2 minutes",
      ],
      correct: 1,
    },
    sort: {
      prompt:
        "Sort each statistical measure by whether it summarizes center or describes variation (spread).",
      pairs: [
        ["Mean (balancing point of all values)", "Measure of center"],
        ["Median (middle value of ordered data)", "Measure of center"],
        ["Interquartile range (IQR = Q3 - Q1)", "Measure of variation"],
        ["Mean absolute deviation (MAD)", "Measure of variation"],
      ],
    },
    check: {
      prompt:
        "Suppose every student in a seminar scores exactly 88 points on a lab check (88, 88, 88, 88, 88). What are the mean (center) and the variation (range and MAD)?",
      choices: [
        "Mean is 0 and variation is 88",
        "Mean is 88 and variation is 88",
        "Mean is 88 and variation is 0",
      ],
      correct: 2,
    },
    reteach:
      "Picture throwing darts at a bullseye marked on a number line. A measure of CENTER tells you where the middle of your dart cluster sits on the board, while a measure of VARIATION tells you how tightly packed or widely scattered the darts are around that spot. Even if every dart hits the exact same value—giving zero variation—the center is still that value, not zero.",
    transfer: {
      setting: "Choosing a morning bus route",
      prompt:
        "Bus Route A and Bus Route B both have a median commute time of 24 minutes. Route A has an IQR of 3 minutes, while Route B has an IQR of 14 minutes. Which route provides more predictable arrival times, and why?",
      choices: [
        "Route A, because its smaller IQR of 3 minutes indicates much less variability around 24 minutes",
        "Route B, because a larger IQR of 14 minutes means more early arrivals",
        "Neither route differs because both share the exact same median of 24 minutes",
      ],
      correct: 0,
    },
    show: {
      prompt:
        "A climate report states: 'October's mean daily high was 64°F, with a range of 28°F.' What distinct job does each number perform in summarizing October's weather?",
      choices: [
        "64°F tells how widely temperatures spread, while 28°F gives the average temperature",
        "64°F summarizes the typical daily high (center), while 28°F describes how widely highs varied (spread)",
        "Both 64°F and 28°F measure center using two different formulas",
      ],
      correct: 1,
      rubric: {
        what: "contrasting measures of center with measures of variation for the same data set",
        notYet:
          "Treats a larger spread value as a higher average or treats identical centers as proof that two data sets behave identically.",
        partly:
          "Categorizes mean, median, range, IQR, and MAD accurately, yet needs prompting to explain what each conveys in a real-world comparison.",
        yes: "Clearly explains how center summarizes typical value while variation quantifies consistency/spread, and interprets both together in context.",
      },
    },
  },

  "ccss.math.6.sp.b.4": {
    materials:
      "scaled number-line strips, dot-plot stickers, histogram interval grids, and five-number summary box-plot templates",
    teach:
      "Three number-line displays organize numerical data for different analytical tasks. A dot plot stacks one dot per observation above its exact value—ideal for smaller sets when seeing individual scores, modes, and gaps matters. A histogram groups data into equal-width consecutive bins with touching bars whose heights give bin frequencies—ideal for large data sets. A box plot displays the five-number summary (minimum, Q1, median, Q3, maximum), dividing ordered data into four 25% quarters so center and the middle 50% (the box from Q1 to Q3) stand out immediately.",
    guided: {
      prompt:
        "A box plot is drawn from the five-number summary min = 12, Q1 = 18, median = 23, Q3 = 30, and max = 41. What percent of the data values lie inside the box between 18 and 30?",
      choices: [
        "25% of the observations",
        "50% of the observations",
        "75% of the observations",
      ],
      correct: 1,
      hint: "Each of the four sections of a box plot—whisker, left half of box, right half of box, whisker—holds one quarter (25%) of the data.",
    },
    practice: {
      prompt:
        "Find the five-number summary (min, Q1, median, Q3, max) needed to construct a box plot for the eight ordered quiz scores: 70, 74, 78, 82, 84, 88, 92, 98.",
      choices: [
        "70, 74, 83, 92, 98",
        "70, 78, 82, 88, 98",
        "70, 76, 83, 90, 98",
      ],
      correct: 2,
    },
    sort: {
      prompt:
        "Match each data-display task on the left to the number-line display best suited for it on the right.",
      pairs: [
        ["Show every individual shoe size for 18 classmates", "Dot plot"],
        ["Group 250 runners' finish times into equal 5-minute intervals", "Histogram"],
        ["Display minimum, quartiles, median, and maximum directly", "Box plot"],
        ["Compare the middle 50% (Q1 to Q3) of two classes side by side", "Box plot"],
      ],
    },
    check: {
      prompt:
        "A histogram of daily bike-share rentals uses equal bins 0–19 (4 days), 20–39 (9 days), 40–59 (12 days), and 60–79 (5 days). How many days had at least 40 rentals, and can you read the exact maximum from the histogram alone?",
      choices: [
        "17 days; no, the histogram only shows the maximum lies in the 60–79 bin",
        "12 days; yes, the exact maximum must be 79 rentals",
        "17 days; yes, the exact maximum is 65 rentals",
      ],
      correct: 0,
    },
    reteach:
      "When building a box plot from an ordered list, slice the list cleanly in half to locate the median first, then slice the lower half in half for Q1 and the upper half in half for Q3. Double-check that the line inside the box marks the MEDIAN—never the mean—and remember that a longer whisker or wider half-box means those 25% of observations are more spread out, NOT that there are more observations inside it.",
    transfer: {
      setting: "Preparing a biology field poster",
      prompt:
        "A student measured wing lengths of 120 monarch butterflies to the nearest millimeter and wants to highlight the overall distribution shape clearly. Why is a histogram with equal-width bins stronger than a dot plot here?",
      choices: [
        "A histogram preserves every single butterfly's exact individual length",
        "A histogram groups 120 measurements into equal-width bins so overall shape stands out clearly",
        "A dot plot cannot display measurements recorded in millimeters",
      ],
      correct: 1,
    },
    show: {
      prompt:
        "A dot plot displays the books read over summer by 10 students: 1, 2, 2, 3, 4, 4, 4, 6, 7, 9. Which five-number summary accurately translates this dot plot into a box plot?",
      choices: [
        "min = 1, Q1 = 3, median = 4, Q3 = 7, max = 9",
        "min = 1, Q1 = 2, median = 4.2, Q3 = 6, max = 9",
        "min = 1, Q1 = 2, median = 4, Q3 = 6, max = 9",
      ],
      correct: 2,
      rubric: {
        what: "choosing, constructing, and reading dot plots, histograms, and box plots on a number line",
        notYet:
          "Plots the mean instead of the median inside a box plot, reads a histogram bin endpoint as an exact raw value, or skips sorting before finding quartiles.",
        partly:
          "Builds dot plots and reads histogram frequencies accurately, yet needs support computing Q1 and Q3 for box plots.",
        yes: "Selects appropriate number-line displays for data sets, computes exact five-number summaries, and interprets dot plots, histograms, and box plots accurately.",
      },
    },
  },

  "ccss.math.6.sp.b.5": {
    materials:
      "data-summary recording sheets, mean fair-share balance strips, ordered sorting cards, and dry-erase boards",
    teach:
      "Summarizing a numerical data set connects four core calculations back to its real-world context: the mean (sum of all values divided by the count—the fair-share balance point), the median (the middle value once sorted from least to greatest, or the average of the two middle values when the count is even), the mode (the most frequent value), and the range (maximum minus minimum). For five daily highs of 66°F, 68°F, 68°F, 72°F, and 76°F, the mean is 350 ÷ 5 = 70°F, the median is 68°F, the mode is 68°F, and the range is 76 - 66 = 10°F.",
    guided: {
      prompt:
        "A sixth grader scored 14, 18, 12, 22, 18, and 18 points across six basketball games. What is the mean score per game?",
      choices: ["18 points", "10 points", "17 points"],
      correct: 2,
      hint: "Add all six game scores together to find the total points, then divide that sum by 6.",
    },
    practice: {
      prompt:
        "Eight music students logged weekly practice hours: 5, 3, 7, 4, 6, 3, 9, and 3. Order the data from least to greatest and find the median and range.",
      choices: [
        "Median 4.5 hours and range 6 hours",
        "Median 5 hours and range 6 hours",
        "Median 4 hours and range 3 hours",
      ],
      correct: 0,
    },
    sort: {
      prompt:
        "For the weekly practice-hour set {3, 3, 3, 4, 5, 6, 7, 9} (sum = 40), match each summary measure to its exact value.",
      pairs: [
        ["Mean", "5 hours"],
        ["Median", "4.5 hours"],
        ["Mode", "3 hours"],
        ["Range", "6 hours"],
      ],
    },
    check: {
      prompt:
        "Five tomato plants yielded 6, 8, 9, 10, and 12 pounds (mean = 9 pounds). A sixth plant adds a yield of 15 pounds. What is the new mean yield across all six plants?",
      choices: ["12 pounds", "10 pounds", "9.5 pounds"],
      correct: 1,
    },
    reteach:
      "Always write out the sorted list in ascending order before finding the median or range—taking the middle of an unsorted list is the most common slip. For mean problems where a new value joins or a target mean is desired, work with the TOTAL SUM: 5 quizzes averaging 88 require a total of 5 × 88 = 440 points, so subtracting the current total immediately reveals the needed score.",
    transfer: {
      setting: "Setting a quiz grade goal",
      prompt:
        "After four math quizzes, Elena has scores of 82, 86, 90, and 86 (sum = 344). What score does she need on her fifth quiz to achieve a mean of exactly 88 across all five quizzes?",
      choices: ["90", "92", "96"],
      correct: 2,
    },
    show: {
      prompt:
        "Seven daily wind-speed readings on a bike trail (in mph) are 11, 8, 14, 8, 12, 23, and 8. Find the mean, median, mode, and range.",
      choices: [
        "Mean 12 mph, median 11 mph, mode 8 mph, range 15 mph",
        "Mean 11 mph, median 12 mph, mode 8 mph, range 15 mph",
        "Mean 12 mph, median 8 mph, mode 11 mph, range 14 mph",
      ],
      correct: 0,
      rubric: {
        what: "computing and interpreting mean, median, mode, and range to summarize numerical data sets in context",
        notYet:
          "Finds the median without sorting the data first, averages an existing mean with a single new score without weighting, or confuses mode with range.",
        partly:
          "Computes mean, median, mode, and range on straightforward odd-sized sets, yet needs support on even-sized medians or target-mean problems.",
        yes: "Accurately calculates mean, median, mode, and range across odd and even data sets and applies total-sum reasoning in real-world contexts.",
      },
    },
  },

  "ccss.math.6.sp.b.5.context": {
    materials:
      "labeled and unlabeled real-world data displays, frequency tables, context-audit checklists, and dry-erase boards",
    teach:
      "Numbers without context cannot tell a trustworthy story, so every statistical report starts by stating two foundational facts: the exact number of observations (n) in the data set, and the attribute under investigation—including how it was measured and its exact units. Count every dot on a dot plot or sum every bar height on a histogram to get n (never count just the number of bins or rows). Reporting 'across 24 sixth-grade backpacks weighed on a digital scale in pounds, the mean is 14.2 pounds' anchors every later calculation in reality.",
    guided: {
      prompt:
        "A dot plot titled 'Daily Water Intake of 6th-Grade Track Athletes (Liters)' has 3 dots at 1.5, 6 dots at 2.0, 5 dots at 2.5, and 4 dots at 3.0. How many observations are in the data set, and what attribute and unit are measured?",
      choices: [
        "18 observations, measuring daily water intake in liters",
        "4 observations, measuring liters per athlete",
        "42 observations, measuring total liters consumed",
      ],
      correct: 0,
      hint: "Add all individual dots across the four stacks (3 + 6 + 5 + 4) and read the graph title for the measured attribute and unit.",
    },
    practice: {
      prompt:
        "A histogram titled 'Mass of Classroom Rock Samples (grams)' shows four frequency bars with heights 5, 8, 11, and 6. How many observations were collected, and what attribute and unit were recorded?",
      choices: [
        "4 observations, measuring rock count in grams",
        "30 observations, measuring rock mass in grams",
        "11 observations, measuring the heaviest rock in grams",
      ],
      correct: 1,
    },
    sort: {
      prompt:
        "Match each line from a student lab report to the data-context component it provides.",
      pairs: [
        ["'We surveyed 32 sixth graders across two homerooms.'", "Number of observations (n)"],
        ["'Each jump was recorded to the nearest centimeter with a meter stick.'", "Measurement method and unit"],
        ["'We investigated standing broad-jump distance.'", "Attribute under investigation"],
        ["'Every bar height was summed: 7 + 9 + 10 + 6 = 32.'", "Number of observations (n)"],
      ],
    },
    check: {
      prompt:
        "A frequency table for 'Minutes Spent Walking to School' lists 5 min (4 students), 10 min (7 students), 15 min (9 students), and 20 min (5 students). A student reports 'n = 4 observations because there are 4 rows.' What went astray, and what is the true count?",
      choices: [
        "The true count is 50 because you add the minute labels 5 + 10 + 15 + 20",
        "The student is right; every row of a frequency table equals one observation",
        "The student counted distinct values instead of summing frequencies; there are 25 observations",
      ],
      correct: 2,
    },
    reteach:
      "Use the three-item Data ID Tag before calculating anything on a table or graph: (1) Count—how many individual subjects or measurements are included? (add all dots or frequencies, never row numbers); (2) Attribute—what exact property was measured?; (3) How & Units—what tool and measurement unit (grams, hours, centimeters) produced those numbers? Filling in that tag makes your summary complete and interpretable.",
    transfer: {
      setting: "Auditing a science-fair board",
      prompt:
        "A science-fair poster shows a box plot spanning 0 to 40 titled 'Bean Sprout Heights,' with no units and no mention of how many plants were measured. What essential context must the presenter add?",
      choices: [
        "The total number of sprouts measured and the measurement unit (such as centimeters)",
        "Only the mode of the data set and a brighter border around the box",
        "A list of possible outliers even if none appear in the sample",
      ],
      correct: 0,
    },
    show: {
      prompt:
        "A frequency chart titled 'Battery Charge Duration of Lab Tablets (Hours)' records 6 hr: 2 tablets, 7 hr: 5 tablets, 8 hr: 9 tablets, 9 hr: 6 tablets, and 10 hr: 3 tablets. Which summary statement accurately reports sample size, attribute, and units?",
      choices: [
        "5 observations measuring tablet model numbers in hours",
        "25 observations measuring battery charge duration of lab tablets in hours",
        "40 observations measuring total hours of tablet use",
      ],
      correct: 1,
      rubric: {
        what: "reporting the number of observations, measured attribute, measurement method, and units of a data set",
        notYet:
          "Counts table rows or histogram bins instead of summing frequencies, or reports raw numbers with no attribute or units.",
        partly:
          "Finds the correct total number of observations, yet omits either the measured attribute or the unit of measurement.",
        yes: "Accurately counts total observations from dot plots, histograms, and frequency tables and clearly states the attribute, measurement method, and units.",
      },
    },
  },

  "ccss.math.6.sp.b.5c": {
    materials:
      "MAD deviation tables, quartile-slicing strips, outlier highlighters, and dry-erase number lines",
    teach:
      "Quantifying center and variability rigorously pairs mean with mean absolute deviation (MAD), and median with interquartile range (IQR), while noting striking patterns or outliers. To compute MAD: find the mean, calculate each value's positive distance |x - mean| from that mean, and average those distances—for {4, 6, 8, 10, 12}, the mean is 8, distances are 4, 2, 0, 2, 4, and MAD = 12 ÷ 5 = 2.4. To compute IQR, subtract Q3 - Q1 to measure the width of the middle 50% of ordered observations.",
    guided: {
      prompt:
        "Compute the mean and the mean absolute deviation (MAD) of the five lab scores: 70, 74, 76, 80, and 80.",
      choices: [
        "Mean 76 and MAD 10",
        "Mean 76 and MAD 3.2",
        "Mean 78 and MAD 4.0",
      ],
      correct: 1,
      hint: "Find the mean first (380 ÷ 5 = 76), list the positive distance of each score from 76 (6, 2, 0, 4, 4), and divide their sum by 5.",
    },
    practice: {
      prompt:
        "Find the median and interquartile range (IQR) of the eight ordered daily temperatures (°F): 54, 58, 60, 62, 66, 68, 72, 76.",
      choices: [
        "Median 64°F and IQR 22°F",
        "Median 64°F and IQR 14°F",
        "Median 64°F and IQR 11°F",
      ],
      correct: 2,
    },
    sort: {
      prompt:
        "For the ordered data set {10, 12, 14, 16, 18, 20, 22, 24} (n = 8), match each measure of center or variability to its exact numerical value.",
      pairs: [
        ["Mean and median of the data set", "17 units"],
        ["Interquartile range (Q3 - Q1)", "8 units"],
        ["Mean absolute deviation (MAD)", "4 units"],
        ["Overall range (max - min)", "14 units"],
      ],
    },
    check: {
      prompt:
        "Six middle-school backpacks weigh 10, 11, 12, 13, 14, and 30 pounds, where 30 pounds is a clear high outlier. How do the median and mean compare?",
      choices: [
        "Median is 12.5 lb while the 30-lb outlier pulls the mean up to 15 lb",
        "Mean is 12.5 lb while the 30-lb outlier pulls the median up to 15 lb",
        "Both mean and median equal 15 lb because outliers move both identically",
      ],
      correct: 0,
    },
    reteach:
      "When computing MAD, never forget the word ABSOLUTE—if you keep plus and minus signs on deviations like -2, -1, 0, 0, +1, +2, they always cancel to 0! Turn every gap into a positive distance from the mean first (2, 1, 0, 0, 1, 2) before averaging. For IQR, remember it measures only the middle box (Q3 - Q1), NOT the full span from minimum to maximum.",
    transfer: {
      setting: "Testing a robotics distance sensor",
      prompt:
        "A robotics sensor measures a 20-cm target six times and outputs 18, 19, 20, 20, 21, and 22 cm (mean = 20 cm). What is the sensor's mean absolute deviation (MAD)?",
      choices: ["0 cm", "1 cm", "4 cm"],
      correct: 1,
    },
    show: {
      prompt:
        "Eight training-club run distances (in miles) are 4, 5, 5, 6, 7, 8, 9, and 20. Compute the median and IQR, and note any striking outlier.",
      choices: [
        "Median 8 miles, IQR 16 miles, with no outlier",
        "Median 6.5 miles, IQR 4.5 miles, with an outlier at 4 miles",
        "Median 6.5 miles, IQR 3.5 miles, with a high outlier at 20 miles",
      ],
      correct: 2,
      rubric: {
        what: "computing median, mean, IQR, and MAD and identifying striking patterns or outliers",
        notYet:
          "Drops absolute value so deviations cancel to 0, computes range instead of IQR, or leaves outliers unnoted.",
        partly:
          "Computes mean and median accurately, yet makes arithmetic slips finding Q1/Q3 or averaging absolute deviations for MAD.",
        yes: "Accurately calculates mean, median, IQR, and MAD and explains how outliers or striking patterns affect those summaries.",
      },
    },
  },

  "ccss.math.6.sp.b.5d": {
    materials:
      "symmetric versus skewed distribution comparison cards, measure-selection decision chart, and real-world data tables",
    teach:
      "Selecting the best measures of center and variability depends on BOTH the shape of the data distribution and the real-world context. When a distribution is roughly symmetric with no extreme outliers, the mean and mean absolute deviation (MAD) fit best because they reflect every single observation evenly. When a distribution is skewed or contains extreme outliers—such as neighborhood home prices or one unusually large donation—the median and interquartile range (IQR) are the better pair because extreme values drag the mean and MAD far away from typical observations while leaving the median and IQR steady.",
    guided: {
      prompt:
        "Seven homes on a street sold for $210k, $225k, $230k, $235k, $240k, $245k, and $980k. Which pair of measures best represents a typical home price and its variability, and why?",
      choices: [
        "Mean and MAD, because the $980k sale makes the distribution symmetric",
        "Mean and range, because range ignores extreme values",
        "Median and IQR, because the $980k outlier strongly skews the mean and MAD upward",
      ],
      correct: 2,
      hint: "Notice that one extreme price pulls the mean far above six of the seven homes; choose the pair resistant to outliers.",
    },
    practice: {
      prompt:
        "A biology class measured 28 maple leaves and observed a roughly symmetric, bell-shaped dot plot centered at 11.5 cm with no gaps or outliers. Which pair of measures best summarizes this distribution?",
      choices: [
        "Mean and mean absolute deviation (MAD)",
        "Median and overall range only",
        "Mode and minimum value only",
      ],
      correct: 0,
    },
    sort: {
      prompt:
        "Match each distribution shape and real-world context to the best-fitting pair of center and variability measures.",
      pairs: [
        ["Symmetric bell-shaped dot plot of bolt lengths with no outliers", "Mean and MAD"],
        ["Right-skewed income data with two extreme high outliers", "Median and IQR"],
        ["Left-skewed quiz scores with two zeros from absent days", "Median and IQR"],
        ["Roughly symmetric daily high temperatures with no extreme spikes", "Mean and MAD"],
      ],
    },
    check: {
      prompt:
        "Eight students logged weekend reading minutes: 30, 32, 34, 35, 35, 36, 38, and 120. The mean is 45 minutes and the median is 35 minutes. Which center better represents a typical student, and why?",
      choices: [
        "The mean of 45 minutes, because a higher average looks stronger",
        "The median of 35 minutes, because the 120-minute outlier pulls the mean above 7 of the 8 students",
        "Both 45 and 35 minutes describe the main cluster equally well",
      ],
      correct: 1,
    },
    reteach:
      "Check the shape first with a two-branch rule: 'Balanced and outlier-free? Pick Mean + MAD. Skewed or pulled by outliers? Pick Median + IQR.' Imagine standing on a seesaw of values: one heavy outlier sitting way out at the end tips the balance point (the mean) sharply toward itself, while the middle person in line (the median) and the middle half of the line (the IQR) barely budge.",
    transfer: {
      setting: "Reporting club fundraising results",
      prompt:
        "Twenty club members raised funds for an animal shelter: 19 members raised between $15 and $25, and 1 member received a $400 matching gift. To tell new recruits what a typical member raises, which measures should the club report?",
      choices: [
        "Mean and range, because every single dollar should raise the typical estimate",
        "Mean and MAD, because 19 clustered values guarantee a symmetric shape",
        "Median and IQR, because the $400 outlier inflates the mean far above what typical members raise",
      ],
      correct: 2,
    },
    show: {
      prompt:
        "A school nurse compares Distribution X (heights of 40 sixth graders, roughly symmetric with no outliers) and Distribution Y (sibling counts of 40 sixth graders, strongly skewed right with a few families of 7–9 children). Which measure pairings best fit both distributions?",
      choices: [
        "Mean and MAD for Distribution X; median and IQR for Distribution Y",
        "Median and IQR for Distribution X; mean and MAD for Distribution Y",
        "Mean and range for both Distribution X and Distribution Y",
      ],
      correct: 0,
      rubric: {
        what: "choosing measures of center and variability that fit the distribution shape and real-world context",
        notYet:
          "Always defaults to mean and range regardless of skewness or outliers, or pairs mean with IQR arbitrarily.",
        partly:
          "Selects median when an obvious outlier is named, yet needs prompting to pair it with IQR and explain why mean and MAD fit symmetric data.",
        yes: "Consistently pairs mean with MAD for symmetric outlier-free distributions and median with IQR for skewed or outlier-affected data, justifying choices in context.",
      },
    },
  },
};
