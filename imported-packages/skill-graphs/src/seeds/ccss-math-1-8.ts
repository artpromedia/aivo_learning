import type { SkillGraph } from "../types.js";

/**
 * Common Core State Standards — Mathematics, Grades 1–8.
 * Source: http://www.corestandards.org/Math/Content/ (released 2010, public domain).
 *
 * This graph completes the K-8 coverage required by
 * `scripts/curriculum-coverage-check.mjs`. The Kindergarten band is
 * already covered by `ccss-math-k.ts`; this file picks up at grade 1.
 *
 * Each grade contributes a handful of representative skills from each
 * domain (Operations & Algebraic Thinking, Number & Operations, Measurement
 * & Data, Geometry; and from grade 6 onward Ratios & Proportional
 * Relationships, Expressions & Equations, Statistics & Probability, and
 * Functions). The intent is to give brain-svc / tutor-svc a real skill
 * surface per grade so a learner enrolled at any grade band can be
 * matched to at least one skill. Deepening each grade's graph is a
 * curriculum-content sprint, not a platform one.
 *
 * Prerequisites are limited to within this graph (the K graph lives in a
 * separate `SkillGraph` so cross-graph references would fail
 * `validateGraph`).
 */
export const ccssMath1To8: SkillGraph = {
  id: "ccss-math-1-8",
  title: "Mathematics — Grades 1–8 (CCSS-aligned)",
  version: "1.0.0",
  source: "Common Core State Standards for Mathematics, Grades 1–8 (2010)",
  framework: "CCSS-Math",
  subject: "math",
  gradeBand: "1",
  skills: [
    // ---- Grade 1 ----
    {
      id: "ccss-math.1.OA.A.1",
      title: "Add and subtract within 20",
      description: "I can solve word problems by adding or subtracting numbers up to 20.",
      subject: "math",
      gradeBand: "1",
      frameworkRefs: [{ framework: "CCSS-Math", code: "1.OA.A.1" }],
      prerequisites: [],
      subDomain: "operations-algebraic-thinking",
      universeRefs: ["u.math.ccss.1-oa-a-1"],
      evidenceStatements: [
        "Builds or draws a model for an add-to, take-from, put-together, take-apart, or compare story within 20 and shows the answer",
        "Writes or selects an equation with a symbol for the unknown that matches a story problem, wherever the unknown sits",
      ],
      // Graph-local entry point: the true prerequisites live in the
      // separate (attested) ccss-math-k graph, which this graph cannot
      // reference (validateGraph rejects cross-graph prerequisites).
      entryPoint: true,
    },
    {
      id: "ccss-math.1.NBT.B.2",
      title: "Understand place value (tens and ones)",
      description: "I can show that a two-digit number is a bundle of tens and some ones.",
      subject: "math",
      gradeBand: "1",
      frameworkRefs: [{ framework: "CCSS-Math", code: "1.NBT.B.2" }],
      prerequisites: [],
      subDomain: "place-value-base-ten",
      // Covers 1.NBT.B.2a too: "a bundle of tens and some ones" cannot be
      // taught without bundling ten ones into one ten, which is 2a.
      universeRefs: ["u.math.ccss.1-nbt-b-2", "u.math.ccss.1-nbt-b-2a"],
      evidenceStatements: [
        "Builds a two-digit number with base-ten materials and points to or states how many tens and how many ones it holds",
        "Bundles ten loose ones into one ten and shows that the bundle and the ten loose ones are the same amount",
        "Matches a two-digit numeral to the base-ten model that shows its tens and ones",
      ],
      // Graph-local entry point (true prerequisites sit in ccss-math-k).
      entryPoint: true,
    },
    {
      id: "ccss-math.1.NBT.C.4",
      title: "Add within 100 using place value",
      description: "I can add a two-digit number and a multiple of ten using tens and ones.",
      subject: "math",
      gradeBand: "1",
      frameworkRefs: [{ framework: "CCSS-Math", code: "1.NBT.C.4" }],
      prerequisites: ["ccss-math.1.NBT.B.2"],
      subDomain: "place-value-base-ten",
      universeRefs: ["u.math.ccss.1-nbt-c-4"],
      evidenceStatements: [
        // Evidence stays within the attested description's scope (two-digit
        // plus a multiple of ten); the entry's two-digit-plus-one-digit
        // remainder is the draft skill ccss-math.1.NBT.C.4.regrouping.
        "Builds a two-digit number and a multiple of ten with base-ten materials, joins the tens, and names the sum",
        "Adds a two-digit number and a multiple of ten, then shows or tells which place changed and why",
      ],
    },
    {
      id: "ccss-math.1.MD.B.3",
      title: "Tell and write time (hour and half-hour)",
      description: "I can tell time to the hour and half-hour on a clock.",
      subject: "math",
      gradeBand: "1",
      frameworkRefs: [{ framework: "CCSS-Math", code: "1.MD.B.3" }],
      prerequisites: [],
      subDomain: "measurement-data",
      universeRefs: ["u.math.ccss.1-md-b-3"],
      evidenceStatements: [
        "Reads an analog or digital clock showing an hour or half-hour time and says, signs, or selects the matching time",
        "Writes a shown clock time to the hour or half-hour, or sets a clock to a named time",
      ],
      // Graph-local entry point: time-telling opens this graph's
      // measurement-data strand (no in-graph predecessor exists).
      entryPoint: true,
    },
    {
      id: "ccss-math.1.G.A.2",
      title: "Compose 2D shapes",
      description: "I can put shapes together to make new shapes.",
      subject: "math",
      gradeBand: "1",
      frameworkRefs: [{ framework: "CCSS-Math", code: "1.G.A.2" }],
      prerequisites: [],
      subDomain: "geometry-k5",
      universeRefs: ["u.math.ccss.1-g-a-2"],
      evidenceStatements: [
        "Combines flat shapes or solid shapes to build a named composite shape, such as filling a hexagon with a trapezoid and triangles",
        "Uses a composite shape just built as one piece of a new, larger shape",
      ],
      // Graph-local entry point (true prerequisites sit in ccss-math-k).
      entryPoint: true,
    },

    // ---- Grade 2 ----
    {
      id: "ccss-math.2.OA.B.2",
      title: "Fluently add and subtract within 20",
      description: "I can quickly add or subtract any two numbers up to 20 from memory.",
      subject: "math",
      gradeBand: "2",
      frameworkRefs: [{ framework: "CCSS-Math", code: "2.OA.B.2" }],
      prerequisites: ["ccss-math.1.OA.A.1"],
      subDomain: "operations-algebraic-thinking",
      universeRefs: ["u.math.ccss.2-oa-b-2"],
      evidenceStatements: [
        "Gives, shows, or selects any sum or difference within 20 using mental strategies, at the learner's own pace",
        "Produces all sums of two one-digit numbers from memory or an efficient derived-fact strategy, at the learner's own pace",
      ],
    },
    {
      id: "ccss-math.2.NBT.A.1",
      title: "Place value to 1000",
      description: "I can read and write numbers up to 1000 using hundreds, tens, and ones.",
      subject: "math",
      gradeBand: "2",
      frameworkRefs: [{ framework: "CCSS-Math", code: "2.NBT.A.1" }],
      prerequisites: ["ccss-math.1.NBT.B.2"],
      subDomain: "place-value-base-ten",
      // The lettered parts 2.NBT.A.1a/1b are separate draft skills in the
      // k12w1-math-k-8 expansion graph (bundling ten tens, whole hundreds).
      universeRefs: ["u.math.ccss.2-nbt-a-1"],
      evidenceStatements: [
        "Builds a three-digit number with hundreds, tens, and ones materials and points to or states what each digit stands for",
        "Shows that a 0 digit holds a place, such as modeling 460 with hundreds, tens, and no loose ones",
      ],
    },
    {
      id: "ccss-math.2.NBT.B.5",
      title: "Fluently add and subtract within 100",
      description: "I can add and subtract two-digit numbers using place value and regrouping.",
      subject: "math",
      gradeBand: "2",
      frameworkRefs: [{ framework: "CCSS-Math", code: "2.NBT.B.5" }],
      prerequisites: ["ccss-math.2.NBT.A.1"],
      subDomain: "place-value-base-ten",
      universeRefs: ["u.math.ccss.2-nbt-b-5"],
      evidenceStatements: [
        // Evidence keeps the attested place-value-and-regrouping framing;
        // the content range (any pair within 100) is unchanged.
        "Adds or subtracts any pair of numbers within 100 by working with tens and ones and regrouping when needed, at the learner's own pace",
        "Shows one solution path with a model or jotting, such as adding the tens and then the ones",
      ],
    },
    {
      id: "ccss-math.2.G.A.1",
      title: "Recognise shapes by their attributes",
      description: "I can name shapes from their number of sides, corners, and faces.",
      subject: "math",
      gradeBand: "2",
      frameworkRefs: [{ framework: "CCSS-Math", code: "2.G.A.1" }],
      prerequisites: [],
      subDomain: "geometry-k5",
      universeRefs: ["u.math.ccss.2-g-a-1"],
      evidenceStatements: [
        // Evidence stays within the attested recognise-and-name scope; the
        // entry's draw-a-shape remainder is the draft skill
        // ccss-math.2.G.A.1.draw (scope_conflict in the SME sheet).
        "Names a shown shape as a triangle, quadrilateral, pentagon, hexagon, or cube by counting its sides, angles, or faces",
        "Picks out, from a mixed set, every shape that matches a stated attribute, such as all the shapes with five angles",
      ],
      // Graph-local entry point: the true prerequisites (grade-1 shape
      // attributes, ccss-math.1.G.A.1) live in the k12w1-math-k-8 graph,
      // which this graph cannot reference.
      entryPoint: true,
    },
    {
      id: "ccss-math.2.MD.A.1",
      title: "Measure lengths with tools",
      description: "I can measure the length of an object using a ruler or measuring tape.",
      subject: "math",
      gradeBand: "2",
      frameworkRefs: [{ framework: "CCSS-Math", code: "2.MD.A.1" }],
      prerequisites: [],
      subDomain: "measurement-data",
      universeRefs: ["u.math.ccss.2-md-a-1"],
      evidenceStatements: [
        // Evidence stays within the attested measure-with-a-given-tool
        // scope; the entry's tool-selection remainder is the draft skill
        // ccss-math.2.MD.A.1.tools (scope_conflict in the SME sheet).
        "Measures the length of several everyday objects with the ruler or measuring tape provided, naming the unit used",
        "Measures an object's length to the nearest whole unit, starting from the zero mark and reading the scale",
      ],
      // Graph-local entry point: the true prerequisite (measuring with
      // repeated units, ccss-math.1.MD.A.2) lives in the k12w1-math-k-8
      // graph, which this graph cannot reference.
      entryPoint: true,
    },

    // ---- Grade 3 ----
    {
      id: "ccss-math.3.OA.A.1",
      title: "Interpret products of whole numbers",
      description: "I can explain what 5 × 7 means as 5 groups of 7 objects.",
      subject: "math",
      gradeBand: "3",
      frameworkRefs: [{ framework: "CCSS-Math", code: "3.OA.A.1" }],
      prerequisites: ["ccss-math.2.OA.B.2"],
      subDomain: "operations-algebraic-thinking",
      universeRefs: ["u.math.ccss.3-oa-a-1"],
      evidenceStatements: [
        "Builds or draws the equal-groups meaning of a given product, showing the number of groups and the number in each group",
        "Matches a multiplication expression to the story or array it describes, and tells or shows what each factor stands for",
      ],
    },
    {
      id: "ccss-math.3.NF.A.1",
      title: "Understand unit fractions",
      description: "I can show what 1/4 means as one part of a whole split into 4 equal parts.",
      subject: "math",
      gradeBand: "3",
      frameworkRefs: [{ framework: "CCSS-Math", code: "3.NF.A.1" }],
      prerequisites: [],
      subDomain: "fractions-decimals",
      universeRefs: ["u.math.ccss.3-nf-a-1"],
      evidenceStatements: [
        "Builds or shades one part of a whole partitioned into b equal parts and names it as the unit fraction 1/b",
        "Builds a/b from a unit fraction by taking a parts of size 1/b, and names the fraction shown by a shaded model",
      ],
      // Graph-local entry point: the true prerequisite (equal shares of
      // shapes, ccss-math.2.G.A.3) lives in the k12w1-math-k-8 graph,
      // which this graph cannot reference.
      entryPoint: true,
    },
    {
      id: "ccss-math.3.MD.C.7",
      title: "Find area of rectangles",
      description: "I can find the area of a rectangle by multiplying its side lengths.",
      subject: "math",
      gradeBand: "3",
      frameworkRefs: [{ framework: "CCSS-Math", code: "3.MD.C.7" }],
      prerequisites: ["ccss-math.3.OA.A.1"],
      subDomain: "measurement-data",
      // Covers 3.MD.C.7b's first clause: multiplying side lengths to solve
      // rectangle area problems IS this skill's attested description. 7b's
      // second clause (represent products as rectangular areas) exceeds it
      // and is the draft skill ccss-math.3.MD.C.7b.represent (scope_conflict
      // in the SME sheet; both list the 7b entry). The other lettered parts
      // (7a tiling argument, 7c distributive, 7d rectilinear) are draft
      // skills in the k12w1-math-k-8 graph.
      universeRefs: ["u.math.ccss.3-md-c-7", "u.math.ccss.3-md-c-7b"],
      evidenceStatements: [
        "Finds a rectangle's area by multiplying its side lengths, including in real-world problems such as the area of a garden bed",
        "Writes the multiplication equation that gives a rectangle's area from its labeled side lengths",
      ],
    },

    // ---- Grade 4 ----
    {
      id: "ccss-math.4.OA.A.3",
      title: "Solve multi-step word problems",
      description:
        "I can solve word problems that use more than one step, with whole-number answers.",
      subject: "math",
      gradeBand: "4",
      frameworkRefs: [{ framework: "CCSS-Math", code: "4.OA.A.3" }],
      prerequisites: ["ccss-math.3.OA.A.1"],
      subDomain: "operations-algebraic-thinking",
      universeRefs: ["u.math.ccss.4-oa-a-3"],
      evidenceStatements: [
        // Evidence stays within the attested solve-multi-step scope; the
        // entry's letter-equation, remainder-interpretation and
        // estimation-check remainder is the draft skill
        // ccss-math.4.OA.A.3.modeling (scope_conflict in the SME sheet).
        "Works a word problem that takes two or more steps with the four operations, carrying each step's result into the next, and gives a whole-number answer",
        "Shows or tells the sequence of steps used, with the calculation that goes with each step",
      ],
    },
    {
      id: "ccss-math.4.NBT.B.4",
      title: "Add and subtract multi-digit numbers",
      description:
        "I can add or subtract numbers with several digits using the standard algorithm.",
      subject: "math",
      gradeBand: "4",
      frameworkRefs: [{ framework: "CCSS-Math", code: "4.NBT.B.4" }],
      prerequisites: ["ccss-math.2.NBT.A.1"],
      subDomain: "place-value-base-ten",
      universeRefs: ["u.math.ccss.4-nbt-b-4"],
      evidenceStatements: [
        "Adds multi-digit whole numbers with the standard algorithm, lining up places and regrouping correctly, at the learner's own pace",
        "Subtracts multi-digit whole numbers with the standard algorithm, including across zeros, and shows one regrouping step with place-value language",
      ],
    },
    {
      id: "ccss-math.4.NF.B.3",
      title: "Add and subtract fractions with like denominators",
      description: "I can add or subtract fractions when their bottom numbers are the same.",
      subject: "math",
      gradeBand: "4",
      frameworkRefs: [{ framework: "CCSS-Math", code: "4.NF.B.3" }],
      prerequisites: ["ccss-math.3.NF.A.1"],
      subDomain: "fractions-decimals",
      // Covers 4.NF.B.3a too: joining and separating same-whole parts IS
      // what this skill's like-denominator adding and subtracting means.
      // The umbrella entry's decompose-into-unit-fractions claim is the
      // draft skill ccss-math.4.NF.B.3b's scope (scope_conflict in the
      // SME sheet); the umbrella is listed on both.
      universeRefs: ["u.math.ccss.4-nf-b-3", "u.math.ccss.4-nf-b-3a"],
      evidenceStatements: [
        "Adds two like-denominator fractions by joining parts of the same whole, showing the joined amount on one model",
        "Subtracts like-denominator fractions by separating parts of the same whole and names what remains",
      ],
    },

    // ---- Grade 5 ----
    {
      id: "ccss-math.5.NBT.B.5",
      title: "Multiply multi-digit whole numbers",
      description: "I can multiply numbers with several digits using the standard algorithm.",
      subject: "math",
      gradeBand: "5",
      frameworkRefs: [{ framework: "CCSS-Math", code: "5.NBT.B.5" }],
      prerequisites: ["ccss-math.4.NBT.B.4"],
      subDomain: "place-value-base-ten",
      universeRefs: ["u.math.ccss.5-nbt-b-5"],
      evidenceStatements: [
        "Multiplies multi-digit whole numbers with the standard algorithm, placing partial products correctly, at the learner's own pace",
        "Explains one step of a worked multiplication in place-value terms, such as why a partial product is shifted one place",
      ],
    },
    {
      id: "ccss-math.5.NF.A.1",
      title: "Add and subtract fractions with unlike denominators",
      description: "I can add or subtract fractions even when their bottom numbers are different.",
      subject: "math",
      gradeBand: "5",
      frameworkRefs: [{ framework: "CCSS-Math", code: "5.NF.A.1" }],
      prerequisites: ["ccss-math.4.NF.B.3"],
      subDomain: "fractions-decimals",
      universeRefs: ["u.math.ccss.5-nf-a-1"],
      evidenceStatements: [
        "Adds or subtracts two fractions with unlike denominators by first rewriting both with a common denominator",
        "Adds or subtracts mixed numbers with unlike denominators, showing the renaming step",
      ],
    },
    {
      id: "ccss-math.5.G.A.1",
      title: "Plot points on a coordinate plane",
      description: "I can plot points on a graph using ordered pairs (x, y).",
      subject: "math",
      gradeBand: "5",
      frameworkRefs: [{ framework: "CCSS-Math", code: "5.G.A.1" }],
      prerequisites: [],
      subDomain: "geometry-k5",
      universeRefs: ["u.math.ccss.5-g-a-1"],
      evidenceStatements: [
        "Plots a point from an ordered pair on a coordinate grid, moving along the x-axis and then the y-axis",
        "Reads each coordinate of a plotted point as a distance from the origin along its matching axis",
      ],
      // Graph-local entry point: the true prerequisite (number-line
      // placement, ccss-math.2.MD.B.6) lives in the k12w1-math-k-8 graph,
      // which this graph cannot reference.
      entryPoint: true,
    },

    // ---- Grade 6 ----
    {
      id: "ccss-math.6.RP.A.3",
      title: "Use ratio and rate reasoning",
      description:
        "I can use ratios and unit rates to solve real-world problems (recipes, prices, speeds).",
      subject: "math",
      gradeBand: "6",
      frameworkRefs: [{ framework: "CCSS-Math", code: "6.RP.A.3" }],
      prerequisites: ["ccss-math.5.NF.A.1"],
      subDomain: "ratios-proportional-relationships",
      // Covers 6.RP.A.3b too: unit-rate problems about prices and speeds
      // ARE this skill's attested description. The other lettered parts
      // (3a tables/plots, 3c percent, 3d conversions) are draft skills in
      // the k12w1-math-k-8 graph.
      universeRefs: ["u.math.ccss.6-rp-a-3", "u.math.ccss.6-rp-a-3b"],
      evidenceStatements: [
        "Solves a real-world ratio or rate problem using a table of equivalent ratios, a tape diagram, a double number line, or an equation",
        "Solves a unit-rate problem, such as a price per item or a constant speed, and uses the unit rate to answer a follow-up question",
      ],
    },
    {
      id: "ccss-math.6.EE.B.5",
      title: "Solve one-variable equations",
      description: "I can find the value of x in an equation like x + 3 = 7.",
      subject: "math",
      gradeBand: "6",
      frameworkRefs: [{ framework: "CCSS-Math", code: "6.EE.B.5" }],
      prerequisites: [],
      subDomain: "expressions-equations",
      universeRefs: ["u.math.ccss.6-ee-b-5"],
      evidenceStatements: [
        // Evidence stays within the attested equations-only scope; the
        // entry's inequality remainder is the draft skill
        // ccss-math.6.EE.B.5.inequalities (scope_conflict in the SME sheet).
        "Tests each value from a given set by substitution to decide which, if any, make an equation true",
        "Explains why a tested value is or is not a solution by comparing the equation's two sides after substituting it",
      ],
      // Graph-local entry point: the true prerequisites (evaluating
      // variable expressions, ccss-math.6.EE.A.2c) live in the
      // k12w1-math-k-8 graph, which this graph cannot reference.
      entryPoint: true,
    },
    {
      id: "ccss-math.6.SP.B.5",
      title: "Summarize numerical data sets",
      description: "I can describe a data set using mean, median, mode, and range.",
      subject: "math",
      gradeBand: "6",
      frameworkRefs: [{ framework: "CCSS-Math", code: "6.SP.B.5" }],
      prerequisites: [],
      subDomain: "statistics-probability-6-8",
      // The lettered parts are draft skills in the k12w1-math-k-8 graph
      // (5a+5b as 6.SP.B.5.context, 5c, 5d).
      universeRefs: ["u.math.ccss.6-sp-b-5"],
      evidenceStatements: [
        // Evidence stays within the attested mean/median/mode/range scope;
        // choosing which measures fit a distribution is the draft skill
        // ccss-math.6.SP.B.5d.
        "Summarizes a numerical data set with its mean, median, mode, and range and states what each says about the data in context",
        "Reports each summary with the units of the data, such as a median of 12 minutes or a range of 5 points",
      ],
      // Graph-local entry point: the true prerequisites (data displays,
      // ccss-math.6.SP.B.4) live in the k12w1-math-k-8 graph, which this
      // graph cannot reference.
      entryPoint: true,
    },

    // ---- Grade 7 ----
    {
      id: "ccss-math.7.NS.A.1",
      title: "Add and subtract rational numbers (incl. negatives)",
      description: "I can add or subtract positive and negative fractions and decimals.",
      subject: "math",
      gradeBand: "7",
      frameworkRefs: [{ framework: "CCSS-Math", code: "7.NS.A.1" }],
      prerequisites: ["ccss-math.5.NF.A.1"],
      subDomain: "the-number-system",
      // The lettered parts 7.NS.A.1a-1d (zero pairs, directed distance,
      // add-the-opposite, properties) are draft skills in the
      // k12w1-math-k-8 graph. The umbrella entry's number-line
      // representation claim exceeds this computation-only description and
      // is evidenced by the draft skills 7.NS.A.1b/1c, which also list the
      // umbrella entry (scope_conflict in the SME sheet).
      universeRefs: ["u.math.ccss.7-ns-a-1"],
      evidenceStatements: [
        "Adds and subtracts positive and negative fractions and decimals, with any mix of signs",
        "States, before computing, whether a sum or difference will come out positive or negative, and confirms the computed result agrees",
      ],
    },
    {
      id: "ccss-math.7.RP.A.2",
      title: "Recognize and represent proportional relationships",
      description: "I can tell whether two quantities are proportional and find the constant.",
      subject: "math",
      gradeBand: "7",
      frameworkRefs: [{ framework: "CCSS-Math", code: "7.RP.A.2" }],
      prerequisites: ["ccss-math.6.RP.A.3"],
      subDomain: "ratios-proportional-relationships",
      // Covers 7.RP.A.2a and 2b too: testing whether quantities are
      // proportional IS "tell whether proportional", and identifying the
      // constant of proportionality IS "find the constant". The other
      // lettered parts (2c equations, 2d point interpretation) are draft
      // skills in the k12w1-math-k-8 graph.
      universeRefs: ["u.math.ccss.7-rp-a-2", "u.math.ccss.7-rp-a-2a", "u.math.ccss.7-rp-a-2b"],
      evidenceStatements: [
        "Decides whether two quantities are proportional by testing a table for equivalent ratios or checking that the graph is a straight line through the origin",
        "Identifies the constant of proportionality from a table, graph, equation, diagram, or verbal description of a proportional relationship",
      ],
    },
    {
      id: "ccss-math.7.G.B.6",
      title: "Solve area, surface area, and volume problems",
      description:
        "I can find the area, surface area, and volume of 2D and 3D shapes I see every day.",
      subject: "math",
      gradeBand: "7",
      frameworkRefs: [{ framework: "CCSS-Math", code: "7.G.B.6" }],
      prerequisites: ["ccss-math.3.MD.C.7"],
      subDomain: "geometry-6-8",
      universeRefs: ["u.math.ccss.7-g-b-6"],
      evidenceStatements: [
        "Solves a real-world area problem for a two-dimensional object composed of triangles, quadrilaterals, and polygons",
        "Solves a real-world volume or surface-area problem for a solid composed of cubes and right prisms, showing the decomposition used",
      ],
    },

    // ---- Grade 8 ----
    {
      id: "ccss-math.8.EE.B.5",
      title: "Graph proportional relationships",
      description: "I can graph a proportional relationship and read the unit rate as the slope.",
      subject: "math",
      gradeBand: "8",
      frameworkRefs: [{ framework: "CCSS-Math", code: "8.EE.B.5" }],
      prerequisites: ["ccss-math.7.RP.A.2", "ccss-math.5.G.A.1"],
      subDomain: "expressions-equations",
      universeRefs: ["u.math.ccss.8-ee-b-5"],
      evidenceStatements: [
        "Graphs a proportional relationship and reads the unit rate as the graph's slope",
        "Compares two proportional relationships given in different representations, such as deciding which of two objects has greater speed from a graph and an equation",
      ],
    },
    {
      id: "ccss-math.8.F.A.1",
      title: "Understand functions",
      description: "I can tell whether a rule is a function (each input gives one output).",
      subject: "math",
      gradeBand: "8",
      frameworkRefs: [{ framework: "CCSS-Math", code: "8.F.A.1" }],
      prerequisites: ["ccss-math.6.EE.B.5"],
      subDomain: "functions-8",
      universeRefs: ["u.math.ccss.8-f-a-1"],
      evidenceStatements: [
        // Evidence stays within the attested one-output-per-input scope;
        // the entry's graph-as-pairs remainder is the draft skill
        // ccss-math.8.F.A.1.graph (scope_conflict in the SME sheet).
        "Decides whether a rule, table, or set of pairs is a function by checking that each input gets exactly one output",
        "Explains why a relation that sends one input to two different outputs fails the function test",
      ],
    },
    {
      id: "ccss-math.8.G.B.7",
      title: "Apply the Pythagorean theorem",
      description: "I can use a² + b² = c² to find a missing side length of a right triangle.",
      subject: "math",
      gradeBand: "8",
      frameworkRefs: [{ framework: "CCSS-Math", code: "8.G.B.7" }],
      prerequisites: ["ccss-math.7.G.B.6"],
      subDomain: "geometry-6-8",
      universeRefs: ["u.math.ccss.8-g-b-7"],
      evidenceStatements: [
        "Applies the Pythagorean Theorem to find an unknown side length of a right triangle in a two-dimensional problem",
        "Applies the theorem in a three-dimensional problem, such as the diagonal of a box, identifying the right triangle used",
      ],
    },
  ],
};
