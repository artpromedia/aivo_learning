import type { SkillGraph } from "../types.js";

/**
 * Common Core State Standards — Mathematics, High School (Grades 9–12).
 * Source: http://www.corestandards.org/Math/Content/HS (public domain).
 *
 * AI-DRAFT — anchored to real CCSS HS conceptual-category codes
 * (HSN-RN, HSA-SSE, HSA-APR, HSA-REI, HSF-IF, HSF-BF, HSF-LE, HSG-CO,
 * HSG-SRT, HSG-GMD, HSS-ID, HSS-IC). NOT YET reviewed by a credentialed
 * secondary math curriculum designer; runtime should treat skills as
 * `scaffold` quality (see `nova.coverageMatrix`) until SME sign-off.
 *
 * CCSS HS skills are organized by *conceptual category* rather than by
 * grade — a learner in any of grades 9–12 may encounter any of these
 * depending on their state's course sequence (traditional Algebra I /
 * Geometry / Algebra II vs. integrated Math I / II / III). To keep the
 * planner workable, every skill below declares its conceptual category
 * via its CCSS code and is tagged to grade 9 by default; the planner
 * uses prerequisite chains (not `gradeBand`) to advance learners.
 *
 * Prerequisites are scoped to within this graph. Anchors back into the
 * `ccss-math-1-8` graph are intentionally omitted (cross-graph refs would
 * fail validateGraph); the runtime mastery-map handles continuity across
 * graphs.
 */
export const ccssMath9To12: SkillGraph = {
  id: "ccss-math-9-12",
  title: "Mathematics — Grades 9–12 (CCSS HS, AI-draft)",
  version: "1.0.0",
  source: "Common Core State Standards for Mathematics, High School conceptual categories (2010)",
  framework: "CCSS-Math",
  subject: "math",
  gradeBand: "9",
  skills: [
    // ---- Number & Quantity ----
    {
      id: "ccss-math.HSN.RN.A.1",
      title: "Rewrite expressions with rational exponents",
      description:
        "I can rewrite expressions using rational exponents and radicals interchangeably.",
      subject: "math",
      gradeBand: "9",
      frameworkRefs: [{ framework: "CCSS-Math", code: "HSN-RN.A.1" }],
      prerequisites: [],
      // graph_local_entry_point: Integer-exponent rules and roots are prior K–8 work in other graphs; this is a graph-local entry point.
      subDomain: "number-quantity-hs",
      universeRefs: [
        "u.math.ccss-m.hsn-rn-a-1"
      ],
      evidenceStatements: [
        "For a positive base and a fractional exponent, pairs the power with an equivalent radical and checks the numerical value in a case such as 81^(3/4)."
      ],
      entryPoint: true,
    },

    // ---- Algebra: Seeing Structure in Expressions ----
    {
      id: "ccss-math.HSA.SSE.A.2",
      title: "Use structure to rewrite expressions",
      description:
        "I can see the structure of an expression and rewrite it to reveal new information.",
      subject: "math",
      gradeBand: "9",
      frameworkRefs: [{ framework: "CCSS-Math", code: "HSA-SSE.A.2" }],
      prerequisites: [],
      // graph_local_entry_point: Expression equivalence and distributive reasoning are prior K–8 work in other graphs; this is a graph-local entry point.
      subDomain: "algebra-hs",
      universeRefs: [
        "u.math.ccss-m.hsa-sse-a-2"
      ],
      evidenceStatements: [
        "Marks a repeated quantity or a difference of squares inside an expression and uses that grouping to obtain an equivalent form, for example treating 9t^2 - (t - 1)^2 as a difference of two squares.",
        "Checks a proposed structural rewrite by expanding it, and identifies a non-equivalent rewrite with a counterexample or a marked algebraic step."
      ],
      entryPoint: true,
    },
    {
      id: "ccss-math.HSA.SSE.B.3",
      title: "Choose forms of expressions to reveal properties",
      description:
        "I can factor a quadratic or complete the square to find a maximum, minimum, or zero.",
      subject: "math",
      gradeBand: "9",
      frameworkRefs: [{ framework: "CCSS-Math", code: "HSA-SSE.B.3" }],
      prerequisites: ["ccss-math.HSA.SSE.A.2"],
      subDomain: "algebra-hs",
      universeRefs: [
        "u.math.ccss-m.hsa-sse-b-3",
        "u.math.ccss-m.hsa-sse-b-3a",
        "u.math.ccss-m.hsa-sse-b-3b"
      ],
      evidenceStatements: [
        "Changes a quadratic to a product of factors and obtains its zeros from those factors, checking them in the original expression.",
        "Changes a quadratic to a completed-square form and identifies the extremum and the input where it occurs, accounting for whether the squared term has a positive or negative coefficient."
      ],
    },

    // ---- Algebra: Arithmetic with Polynomials & Rational Expressions ----
    {
      id: "ccss-math.HSA.APR.A.1",
      title: "Add, subtract, and multiply polynomials",
      description:
        "I can add, subtract, and multiply polynomials and explain that polynomials are closed under these operations.",
      subject: "math",
      gradeBand: "9",
      frameworkRefs: [{ framework: "CCSS-Math", code: "HSA-APR.A.1" }],
      prerequisites: ["ccss-math.HSA.SSE.A.2"],
      subDomain: "algebra-hs",
      universeRefs: [
        "u.math.ccss-m.hsa-apr-a-1"
      ],
      evidenceStatements: [
        "Finds sums, differences and products of given polynomials, collecting like powers and retaining the correct signs.",
        "For each of the three operations, uses exponent and coefficient rules or selects linked reasons showing why the result still has finitely many terms with nonnegative integer powers."
      ],
    },
    {
      id: "ccss-math.HSA.APR.B.3",
      title: "Identify zeros of polynomials and graph them",
      description:
        "I can identify the zeros of a polynomial when it is factored and use them to sketch the graph.",
      subject: "math",
      gradeBand: "10",
      frameworkRefs: [{ framework: "CCSS-Math", code: "HSA-APR.B.3" }],
      prerequisites: ["ccss-math.HSA.APR.A.1", "ccss-math.HSA.SSE.B.3"],
      subDomain: "algebra-hs",
      universeRefs: [
        "u.math.ccss-m.hsa-apr-b-3"
      ],
      evidenceStatements: [
        "Starting with a factored polynomial, finds its real zeros and uses factor multiplicities to distinguish a crossing from a touch at each intercept.",
        "Produces a rough graph consistent with the zeros and leading-term behavior of the supplied polynomial, using a plotted check point when the sign between zeros is uncertain."
      ],
    },

    // ---- Algebra: Reasoning with Equations & Inequalities ----
    {
      id: "ccss-math.HSA.REI.B.4",
      title: "Solve quadratic equations",
      description:
        "I can solve a quadratic equation by factoring, completing the square, or using the quadratic formula.",
      subject: "math",
      gradeBand: "9",
      frameworkRefs: [{ framework: "CCSS-Math", code: "HSA-REI.B.4" }],
      prerequisites: ["ccss-math.HSA.SSE.B.3"],
      subDomain: "algebra-hs",
      universeRefs: [
        "u.math.ccss-m.hsa-rei-b-4",
        "u.math.ccss-m.hsa-rei-b-4b"
      ],
      evidenceStatements: [
        "Chooses factoring, completing the square or the quadratic formula for a given quadratic equation, finds all real solutions and checks them by substitution.",
        "When the quadratic formula produces a negative discriminant, records both solutions in a + bi form and checks the pair using substitution or their sum and product."
      ],
    },
    {
      id: "ccss-math.HSA.REI.C.6",
      title: "Solve systems of linear equations",
      description:
        "I can solve a system of two linear equations exactly and approximately, including graphically.",
      subject: "math",
      gradeBand: "9",
      frameworkRefs: [{ framework: "CCSS-Math", code: "HSA-REI.C.6" }],
      prerequisites: [],
      // graph_local_entry_point: Linear equations and coordinate graphs are prior K–8 work in other graphs; this is a graph-local entry point.
      subDomain: "algebra-hs",
      universeRefs: [
        "u.math.ccss-m.hsa-rei-c-6"
      ],
      evidenceStatements: [
        "Solves a pair of linear equations by substitution or elimination and verifies the resulting ordered pair in both equations.",
        "Uses a graph to estimate a noninteger intersection and distinguishes one solution, no solution and infinitely many solutions from the two lines."
      ],
      entryPoint: true,
    },

    // ---- Functions: Interpreting Functions ----
    {
      id: "ccss-math.HSF.IF.B.4",
      title: "Interpret key features of a function from its graph",
      description:
        "I can read intercepts, intervals of increase/decrease, maxima/minima, and end behavior from a graph.",
      subject: "math",
      gradeBand: "9",
      frameworkRefs: [{ framework: "CCSS-Math", code: "HSF-IF.B.4" }],
      prerequisites: ["ccss-math.HSA.REI.C.6"],
      subDomain: "functions-hs",
      universeRefs: [
        "u.math.ccss-m.hsf-if-b-4"
      ],
      evidenceStatements: [
        "On a supplied graph, locates intercepts and turning points and marks intervals of increase and decrease with their input values.",
        "Reads the graph toward each end of its displayed domain and matches the indicated trend to a statement about the quantities being modeled."
      ],
    },
    {
      id: "ccss-math.HSF.IF.C.7",
      title: "Graph functions and show key features",
      description:
        "I can graph linear, quadratic, exponential, and piecewise functions and label key features.",
      subject: "math",
      gradeBand: "10",
      frameworkRefs: [{ framework: "CCSS-Math", code: "HSF-IF.C.7" }],
      prerequisites: ["ccss-math.HSF.IF.B.4"],
      subDomain: "functions-hs",
      universeRefs: [
        "u.math.ccss-m.hsf-if-c-7",
        "u.math.ccss-m.hsf-if-c-7a",
        "u.math.ccss-m.hsf-if-c-7b",
        "u.math.ccss-m.hsf-if-c-7e"
      ],
      evidenceStatements: [
        "Graphs a supplied linear or quadratic rule and labels intercepts and any maximum or minimum, checking the location against substituted values.",
        "Plots a piecewise rule, including an absolute-value or step example, and uses open or closed endpoints to show which rule applies at a boundary.",
        "Graphs an exponential rule and identifies its intercept and limiting horizontal level from the rule and a value table."
      ],
    },

    // ---- Functions: Building & Linear/Exponential Models ----
    {
      id: "ccss-math.HSF.BF.A.1",
      title: "Build a function modeling a relationship",
      description:
        "I can write a function that describes how one quantity depends on another in a real situation.",
      subject: "math",
      gradeBand: "10",
      frameworkRefs: [{ framework: "CCSS-Math", code: "HSF-BF.A.1" }],
      prerequisites: ["ccss-math.HSF.IF.B.4"],
      subDomain: "functions-hs",
      universeRefs: [
        "u.math.ccss-m.hsf-bf-a-1"
      ],
      evidenceStatements: [
        "For a situation with identified input and output quantities, produces a function rule and checks that its values match at least two stated conditions."
      ],
    },
    {
      id: "ccss-math.HSF.LE.A.1",
      title: "Distinguish linear from exponential growth",
      description:
        "I can tell whether a real situation grows by a constant amount (linear) or a constant factor (exponential).",
      subject: "math",
      gradeBand: "9",
      frameworkRefs: [{ framework: "CCSS-Math", code: "HSF-LE.A.1" }],
      prerequisites: [],
      // graph_local_entry_point: Proportional reasoning and simple function tables are prior K–8 work in other graphs; this is a graph-local entry point.
      subDomain: "functions-hs",
      universeRefs: [
        "u.math.ccss-m.hsf-le-a-1",
        "u.math.ccss-m.hsf-le-a-1b",
        "u.math.ccss-m.hsf-le-a-1c"
      ],
      evidenceStatements: [
        "Sorts increasing situations into equal-addition and equal-multiplication patterns and supports the choice with a difference or ratio table.",
        "Connects a stated positive percent increase to its repeated growth factor and distinguishes it from a fixed positive increase per interval."
      ],
      entryPoint: true,
    },

    // ---- Geometry: Congruence ----
    {
      id: "ccss-math.HSG.CO.B.7",
      title: "Use congruence criteria for triangles",
      description:
        "I can decide whether two triangles are congruent using SSS, SAS, ASA, AAS, or HL.",
      subject: "math",
      gradeBand: "10",
      frameworkRefs: [{ framework: "CCSS-Math", code: "HSG-CO.B.7" }],
      prerequisites: [],
    },
    {
      id: "ccss-math.HSG.SRT.B.5",
      title: "Use similarity and congruence to solve problems",
      description:
        "I can use congruence and similarity to find missing measurements and prove geometric statements.",
      subject: "math",
      gradeBand: "10",
      frameworkRefs: [{ framework: "CCSS-Math", code: "HSG-SRT.B.5" }],
      prerequisites: ["ccss-math.HSG.CO.B.7"],
      subDomain: "geometry-hs",
      universeRefs: [
        "u.math.ccss-m.hsg-srt-b-5"
      ],
      evidenceStatements: [
        "Determines a valid triangle congruence or similarity criterion from marked information and uses the correspondence to find a missing side or angle.",
        "Completes an annotated diagram or linked chain of reasons that uses congruent or similar triangles to establish a requested geometric relationship."
      ],
    },
    {
      id: "ccss-math.HSG.GMD.A.3",
      title: "Use volume formulas for cylinders, pyramids, cones, and spheres",
      description: "I can use volume formulas to solve real-world and mathematical problems.",
      subject: "math",
      gradeBand: "10",
      frameworkRefs: [{ framework: "CCSS-Math", code: "HSG-GMD.A.3" }],
      prerequisites: [],
      // graph_local_entry_point: Area, units and earlier solid measurements are prior work in other graphs; this is a graph-local entry point.
      subDomain: "geometry-hs",
      universeRefs: [
        "u.math.ccss-m.hsg-gmd-a-3"
      ],
      evidenceStatements: [
        "Selects and applies the appropriate formula for a cylinder, cone, pyramid or sphere, using consistent length units and reporting cubic units.",
        "Uses a specified volume and the other required dimensions to find a missing positive dimension, checking it in the original volume formula."
      ],
      entryPoint: true,
    },

    // ---- Statistics & Probability ----
    {
      id: "ccss-math.HSS.ID.A.2",
      title: "Compare distributions of two data sets",
      description: "I can compare center, spread, and shape of two data sets to draw conclusions.",
      subject: "math",
      gradeBand: "11",
      frameworkRefs: [{ framework: "CCSS-Math", code: "HSS-ID.A.2" }],
      prerequisites: [],
      // graph_local_entry_point: Middle-grade summaries and distribution plots belong to other graphs; this is a graph-local entry point.
      subDomain: "statistics-probability-hs",
      universeRefs: [
        "u.math.ccss-m.hss-id-a-2"
      ],
      evidenceStatements: [
        "Given two quantitative distributions, chooses a mean-and-standard-deviation or median-and-interquartile-range comparison suited to their shapes and outliers.",
        "Compares the selected centers and spreads in the measured units, linking the conclusion to the two groups using an annotated display, selected claims with reasons, or AAC."
      ],
      entryPoint: true,
    },
    {
      id: "ccss-math.HSS.IC.B.4",
      title: "Use sample data to estimate a population parameter",
      description:
        "I can use a sample mean or proportion to estimate a population value and describe the uncertainty.",
      subject: "math",
      gradeBand: "11",
      frameworkRefs: [{ framework: "CCSS-Math", code: "HSS-IC.B.4" }],
      prerequisites: ["ccss-math.HSS.ID.A.2"],
      subDomain: "statistics-probability-hs",
      universeRefs: [
        "u.math.ccss-m.hss-ic-b-4"
      ],
      evidenceStatements: [
        "Computes a sample mean or sample proportion from a survey and identifies the corresponding population quantity being estimated.",
        "Interprets a supplied uncertainty range around that estimate and distinguishes an estimate from an exact population value."
      ],
    },

    // ---- Pre-Calculus / capstone modeling ----
    {
      id: "ccss-math.HSF.IF.C.8",
      title: "Compare functions across representations",
      description:
        "I can compare key features of two functions presented algebraically, graphically, or in tables.",
      subject: "math",
      gradeBand: "11",
      frameworkRefs: [{ framework: "CCSS-Math", code: "HSF-IF.C.8" }],
      prerequisites: ["ccss-math.HSF.IF.C.7"],
    },
    {
      id: "ccss-math.HSA.REI.D.11",
      title: "Solve equations graphically and approximate solutions",
      description:
        "I can use a graph or table to find where two functions are equal and approximate the solution.",
      subject: "math",
      gradeBand: "12",
      frameworkRefs: [{ framework: "CCSS-Math", code: "HSA-REI.D.11" }],
      prerequisites: ["ccss-math.HSF.IF.C.7", "ccss-math.HSA.REI.B.4"],
      subDomain: "algebra-hs",
      universeRefs: [
        "u.math.ccss-m.hsa-rei-d-11"
      ],
      evidenceStatements: [
        "Across tasks involving linear, polynomial, rational, absolute-value, exponential and logarithmic functions, uses graphs or tables to bracket an input where two outputs agree and refines the estimate to a stated precision within the functions’ domains.",
        "Checks a candidate intersection input by comparing both function values, retaining all displayed intersections in the stated domain."
      ],
    },
    {
      id: "ccss-math.HSF.BF.B.4",
      title: "Find and verify inverse functions",
      description: "I can find the inverse of a function and verify that one undoes the other.",
      subject: "math",
      gradeBand: "12",
      frameworkRefs: [{ framework: "CCSS-Math", code: "HSF-BF.B.4" }],
      prerequisites: ["ccss-math.HSF.BF.A.1"],
      subDomain: "functions-hs",
      universeRefs: [
        "u.math.ccss-m.hsf-bf-b-4",
        "u.math.ccss-m.hsf-bf-b-4a",
        "u.math.ccss-m.hsf-bf-b-4b"
      ],
      evidenceStatements: [
        "For a one-to-one rule such as a nonconstant linear function or a restricted simple power function, solves for the original input and gives the inverse with its domain.",
        "Checks both compositions of a proposed function-inverse pair on their valid domains and obtains the original input in each order."
      ],
    },
  ],
};
