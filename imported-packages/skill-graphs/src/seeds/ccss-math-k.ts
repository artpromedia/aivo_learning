import type { SkillGraph } from "../types.js";

/**
 * Common Core State Standards — Mathematics, Kindergarten.
 * Source: http://www.corestandards.org/Math/Content/K/ (released 2010, public domain).
 * Domains covered: Counting & Cardinality (CC), Operations & Algebraic Thinking (OA),
 * Number & Operations in Base Ten (NBT), Measurement & Data (MD), Geometry (G).
 *
 * Prerequisites encode pedagogical sequence — a learner who has not yet
 * shown 1:1 correspondence (CC.B.4.a) should not be routed into composing
 * teen numbers (NBT.A.1).
 */
export const ccssMathKindergarten: SkillGraph = {
  id: "ccss-math-k",
  title: "Mathematics — Kindergarten (CCSS-aligned)",
  version: "1.0.0",
  source: "Common Core State Standards for Mathematics, Kindergarten (2010)",
  framework: "CCSS-Math",
  subject: "math",
  gradeBand: "K",
  skills: [
    // Counting & Cardinality
    {
      id: "ccss-math.K.CC.A.1",
      title: "Count to 100 by ones and tens",
      description: "I can count to 100 by 1s and by 10s.",
      subject: "math",
      gradeBand: "K",
      frameworkRefs: [
        { framework: "CCSS-Math", code: "K.CC.A.1", label: "Count to 100 by ones and by tens." },
      ],
      prerequisites: [],
      subDomain: "counting-cardinality",
      universeRefs: ["u.math.ccss.k-cc-a-1"],
      evidenceStatements: [
        "Counts forward to 100 by ones aloud, by sign, or on an AAC device, keeping the standard order with no numbers skipped",
        "Counts to 100 by tens, landing on each decade number (10, 20, 30, ...) in order",
      ],
      entryPoint: true,
    },
    {
      id: "ccss-math.K.CC.A.2",
      title: "Count forward from any number",
      description: "I can start counting from any number, not just 1.",
      subject: "math",
      gradeBand: "K",
      frameworkRefs: [{ framework: "CCSS-Math", code: "K.CC.A.2" }],
      prerequisites: ["ccss-math.K.CC.A.1"],
      subDomain: "counting-cardinality",
      universeRefs: ["u.math.ccss.k-cc-a-2"],
      evidenceStatements: [
        "Given a starting number under 100 spoken or shown, continues counting forward by ones for at least the next five numbers without restarting at 1",
      ],
    },
    {
      id: "ccss-math.K.CC.A.3",
      title: "Write numbers 0–20",
      description: "I can write numbers from 0 to 20 and show how many a number is.",
      subject: "math",
      gradeBand: "K",
      frameworkRefs: [{ framework: "CCSS-Math", code: "K.CC.A.3" }],
      prerequisites: ["ccss-math.K.CC.A.1"],
      subDomain: "counting-cardinality",
      universeRefs: ["u.math.ccss.k-cc-a-3"],
      evidenceStatements: [
        "Writes or selects the numeral for any quantity from 0 to 20 shown as a group of objects, using 0 for an empty group",
        "Builds or points to a group of objects that matches a written numeral from 0 to 20",
      ],
    },
    {
      id: "ccss-math.K.CC.B.4",
      title: "Match numbers to quantities (1:1 correspondence)",
      description: "I can match each object to one number when I count.",
      subject: "math",
      gradeBand: "K",
      frameworkRefs: [{ framework: "CCSS-Math", code: "K.CC.B.4" }],
      prerequisites: ["ccss-math.K.CC.A.1"],
      subDomain: "counting-cardinality",
      // Covers K.CC.B.4a too: the skill's title and description ARE the
      // one-name-per-object pairing the lettered part names.
      universeRefs: ["u.math.ccss.k-cc-b-4", "u.math.ccss.k-cc-b-4a"],
      evidenceStatements: [
        "While counting up to 10 objects laid in a row, touches or moves exactly one object for each number name, skipping none and repeating none",
        "Says, signs, or selects the number names in standard order while pairing each name with one object",
      ],
    },
    {
      id: "ccss-math.K.CC.B.5",
      title: "Count up to 20 objects",
      description: "I can count how many things are in a group of up to 20.",
      subject: "math",
      gradeBand: "K",
      frameworkRefs: [{ framework: "CCSS-Math", code: "K.CC.B.5" }],
      prerequisites: ["ccss-math.K.CC.B.4"],
      subDomain: "counting-cardinality",
      universeRefs: ["u.math.ccss.k-cc-b-5"],
      evidenceStatements: [
        "Counts a group of up to 20 objects arranged in a line, array, or circle, or up to 10 scattered objects, and shows how many",
        "When asked for a number from 1 to 20, counts out exactly that many objects from a larger collection",
      ],
    },
    {
      id: "ccss-math.K.CC.C.6",
      title: "Compare groups (greater / less / equal)",
      description: "I can tell which group has more, fewer, or the same number of things.",
      subject: "math",
      gradeBand: "K",
      frameworkRefs: [{ framework: "CCSS-Math", code: "K.CC.C.6" }],
      prerequisites: ["ccss-math.K.CC.B.5"],
      subDomain: "counting-cardinality",
      universeRefs: ["u.math.ccss.k-cc-c-6"],
      evidenceStatements: [
        "Given two groups of up to 10 objects, points to or names the group with more and the group with fewer, or shows the groups are equal",
        "Checks a more/fewer answer by matching objects one-to-one or by counting both groups",
      ],
    },
    {
      id: "ccss-math.K.CC.C.7",
      title: "Compare written numbers 1–10",
      description: "I can compare two written numbers between 1 and 10.",
      subject: "math",
      gradeBand: "K",
      frameworkRefs: [{ framework: "CCSS-Math", code: "K.CC.C.7" }],
      prerequisites: ["ccss-math.K.CC.A.3", "ccss-math.K.CC.C.6"],
      subDomain: "counting-cardinality",
      universeRefs: ["u.math.ccss.k-cc-c-7"],
      evidenceStatements: [
        "Given two written numerals between 1 and 10, points to or names which is greater and which is less",
      ],
    },

    // Operations & Algebraic Thinking
    {
      id: "ccss-math.K.OA.A.1",
      title: "Show addition and subtraction with objects, drawings, fingers",
      description: "I can show adding and taking away with things I can move.",
      subject: "math",
      gradeBand: "K",
      frameworkRefs: [{ framework: "CCSS-Math", code: "K.OA.A.1" }],
      prerequisites: ["ccss-math.K.CC.B.5"],
      subDomain: "operations-algebraic-thinking",
      universeRefs: ["u.math.ccss.k-oa-a-1"],
      evidenceStatements: [
        "Acts out or builds an addition or subtraction situation within 10 using objects, fingers, drawings, or sounds",
        "Matches an expression such as 3 + 2 or 5 - 1 to the objects or picture that shows it",
      ],
    },
    {
      id: "ccss-math.K.OA.A.2",
      title: "Solve word problems within 10",
      description: "I can solve add and subtract story problems with numbers up to 10.",
      subject: "math",
      gradeBand: "K",
      frameworkRefs: [{ framework: "CCSS-Math", code: "K.OA.A.2" }],
      prerequisites: ["ccss-math.K.OA.A.1"],
      subDomain: "operations-algebraic-thinking",
      universeRefs: ["u.math.ccss.k-oa-a-2"],
      evidenceStatements: [
        "Solves an add-to or take-from story problem within 10 by building or drawing it and showing the answer",
        "Solves a put-together or take-apart story problem within 10 with objects or a drawing, and writes or selects a matching equation",
      ],
    },
    {
      id: "ccss-math.K.OA.A.5",
      title: "Fluently add and subtract within 5",
      description: "I can quickly add and take away numbers up to 5.",
      subject: "math",
      gradeBand: "K",
      frameworkRefs: [{ framework: "CCSS-Math", code: "K.OA.A.5" }],
      prerequisites: ["ccss-math.K.OA.A.2"],
      subDomain: "operations-algebraic-thinking",
      universeRefs: ["u.math.ccss.k-oa-a-5"],
      evidenceStatements: [
        "Gives, shows, or selects the answer to any addition or subtraction fact within 5 from memory or a known pairing, without counting out all the objects, at the learner's own pace",
      ],
    },

    // Number & Operations in Base Ten
    {
      id: "ccss-math.K.NBT.A.1",
      title: "Compose and decompose teen numbers (11–19)",
      description: "I can show that 14 is 1 ten and 4 ones.",
      subject: "math",
      gradeBand: "K",
      frameworkRefs: [{ framework: "CCSS-Math", code: "K.NBT.A.1" }],
      prerequisites: ["ccss-math.K.CC.B.5", "ccss-math.K.OA.A.1"],
      subDomain: "place-value-base-ten",
      universeRefs: ["u.math.ccss.k-nbt-a-1"],
      evidenceStatements: [
        "Builds any number from 11 to 19 with a group of ten ones and some extra ones, using counters or a ten frame",
        "Records a teen-number decomposition with a drawing or an equation such as 16 = 10 + 6",
        "Points to which part of a built teen number is the ten and which part is the extra ones",
      ],
    },

    // Measurement & Data
    {
      id: "ccss-math.K.MD.A.1",
      title: "Describe measurable attributes",
      description: "I can talk about how long, how heavy, or how big things are.",
      subject: "math",
      gradeBand: "K",
      frameworkRefs: [{ framework: "CCSS-Math", code: "K.MD.A.1" }],
      prerequisites: [],
      subDomain: "measurement-data",
      universeRefs: ["u.math.ccss.k-md-a-1"],
      evidenceStatements: [
        "Points to or names something about a shown object that can be measured, such as how long or how heavy it is",
        "Names or selects two different measurable attributes of a single object",
      ],
      entryPoint: true,
    },
    {
      id: "ccss-math.K.MD.B.3",
      title: "Sort and count categories",
      description: "I can put things into groups and count each group.",
      subject: "math",
      gradeBand: "K",
      frameworkRefs: [{ framework: "CCSS-Math", code: "K.MD.B.3" }],
      prerequisites: ["ccss-math.K.CC.B.5", "ccss-math.K.MD.A.1"],
      subDomain: "measurement-data",
      universeRefs: ["u.math.ccss.k-md-b-3"],
      evidenceStatements: [
        "Sorts a mixed collection into given categories and counts how many objects are in each category, with up to 10 per category",
        "Points to or names the category with the most objects and the one with the fewest after sorting",
      ],
    },

    // Geometry
    {
      id: "ccss-math.K.G.A.1",
      title: "Identify and name basic shapes",
      description: "I can name circles, squares, triangles, rectangles, and other shapes.",
      subject: "math",
      gradeBand: "K",
      frameworkRefs: [{ framework: "CCSS-Math", code: "K.G.A.1" }],
      prerequisites: [],
      subDomain: "geometry-k5",
      universeRefs: ["u.math.ccss.k-g-a-1"],
      evidenceStatements: [
        "Points to or names squares, circles, triangles, rectangles, hexagons, cubes, cones, cylinders, and spheres found in the room or in pictures",
        "Shows or tells where a named object is using a position word such as above, below, beside, in front of, behind, or next to",
      ],
      entryPoint: true,
    },
    {
      id: "ccss-math.K.G.B.4",
      title: "Compare 2D and 3D shapes",
      description: "I can tell how shapes are alike and different (sides, corners, flat or solid).",
      subject: "math",
      gradeBand: "K",
      frameworkRefs: [{ framework: "CCSS-Math", code: "K.G.B.4" }],
      prerequisites: ["ccss-math.K.G.A.1"],
      subDomain: "geometry-k5",
      universeRefs: ["u.math.ccss.k-g-b-4"],
      evidenceStatements: [
        "Given two flat or solid shapes in different sizes or orientations, shows or tells one way they are alike and one way they differ, using informal words for sides, corners, and faces",
        "Points to the sides, the corners, or the equal-length parts of a shape when asked",
      ],
    },
    {
      id: "ccss-math.K.G.B.6",
      title: "Compose simple shapes from smaller shapes",
      description: "I can put two triangles together to make a rectangle.",
      subject: "math",
      gradeBand: "K",
      frameworkRefs: [{ framework: "CCSS-Math", code: "K.G.B.6" }],
      prerequisites: ["ccss-math.K.G.B.4"],
      subDomain: "geometry-k5",
      universeRefs: ["u.math.ccss.k-g-b-6"],
      evidenceStatements: [
        "Joins pattern blocks or cut-out shapes to fill the outline of a larger target shape with no gaps",
        "Combines two simple shapes, such as two triangles, to make a named new shape and shows the result",
      ],
    },
  ],
};
