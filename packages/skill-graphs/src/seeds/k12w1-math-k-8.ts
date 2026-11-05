import type { SkillGraph } from "../types.js";

/**
 * K12-2 Wave 1 — math universe expansion graph (K-8).
 *
 * New DRAFT skills for every math universe entry that no existing seed
 * skill covers (docs/curriculum/k12-2/manifest-math.json rows with
 * neither `existingSkillIds` nor an honest parent-standard join), plus
 * new lettered skills where a parent standard's existing skill does not
 * honestly teach the lettered part. Authored against
 * data/k12-universe/math.json per docs/curriculum/k12-2/CONVENTIONS.md.
 *
 * One file spans the whole K-8 wave so cross-grade prerequisites stay
 * within one graph (`validateGraph` rejects cross-graph references).
 * Grades are authored in ascending order; later slices append their
 * grades below the earlier ones.
 *
 * Cross-graph note: some K skills here have their true prerequisite in
 * the attested `ccss-math-k` / `ccss-math-1-8` graphs (e.g. K.G.A.2
 * follows K.G.A.1). Those are marked graph-local entry points and
 * flagged in docs/curriculum/k12-2/sme-review-math.md.
 *
 * Everything here is DRAFT (provenance ai_drafted, reviewer null) —
 * no attestation, review fields unsigned.
 */
export const k12w1MathK8: SkillGraph = {
  id: "k12w1-math-k-8",
  title: "Mathematics — K-8 universe expansion (K12-2 Wave 1, draft)",
  version: "0.1.0",
  source: "K12-2 Wave 1 — authored against data/k12-universe/math.json",
  framework: "CCSS-Math",
  subject: "math",
  gradeBand: "K",
  status: "draft",
  skills: [
    // ---- Kindergarten ----
    // Counting & Cardinality (lettered parts of K.CC.B.4 that the
    // existing ccss-math.K.CC.B.4 skill does not teach).
    {
      id: "ccss-math.K.CC.B.4b",
      title: "The last number counted tells how many",
      description: "I can count a group and show that the last number counted tells how many there are.",
      subject: "math",
      gradeBand: "K",
      frameworkRefs: [{ framework: "CCSS-Math", code: "K.CC.B.4b" }],
      prerequisites: [],
      subDomain: "counting-cardinality",
      // Also carries the umbrella entry: its "counting tells how many"
      // claim is evidenced here, not by the parent's 1:1-pairing skill.
      universeRefs: ["u.math.ccss.k-cc-b-4", "u.math.ccss.k-cc-b-4b"],
      evidenceStatements: [
        "After counting a group of up to 10 objects, answers 'how many?' with the last number name used, without recounting",
        "Shows that the count stays the same when the same objects are spread out or rearranged and counted again",
      ],
      // Graph-local entry point: the true prerequisite
      // (ccss-math.K.CC.B.4, one-to-one pairing) lives in the attested
      // ccss-math-k graph, which this graph cannot reference.
      entryPoint: true,
    },
    {
      id: "ccss-math.K.CC.B.4c",
      title: "The next number means one more",
      description: "I can show that the next counting number means one more thing was added.",
      subject: "math",
      gradeBand: "K",
      frameworkRefs: [{ framework: "CCSS-Math", code: "K.CC.B.4c" }],
      prerequisites: ["ccss-math.K.CC.B.4b"],
      subDomain: "counting-cardinality",
      universeRefs: ["u.math.ccss.k-cc-b-4c"],
      evidenceStatements: [
        "Given a counted group, adds one object and names or selects the new total without recounting from 1",
        "Builds a row or tower for a number, then shows the number that is one larger by adding exactly one more piece",
      ],
    },

    // Operations & Algebraic Thinking
    {
      id: "ccss-math.K.OA.A.3",
      title: "Break a number into two parts",
      description: "I can take a group of up to 10 things and show different pairs of smaller groups that make it.",
      subject: "math",
      gradeBand: "K",
      frameworkRefs: [{ framework: "CCSS-Math", code: "K.OA.A.3" }],
      prerequisites: ["ccss-math.K.CC.B.4b"],
      subDomain: "operations-algebraic-thinking",
      universeRefs: ["u.math.ccss.k-oa-a-3"],
      evidenceStatements: [
        "Splits a set of up to 10 objects into two parts in at least two different ways, such as 7 as 5 and 2 and as 4 and 3",
        "Records a chosen split with a drawing or an equation such as 7 = 5 + 2",
      ],
    },
    {
      id: "ccss-math.K.OA.A.4",
      title: "Make ten from any start number",
      description: "I can find how many more make 10 when I start with any number from 1 to 9.",
      subject: "math",
      gradeBand: "K",
      frameworkRefs: [{ framework: "CCSS-Math", code: "K.OA.A.4" }],
      prerequisites: ["ccss-math.K.OA.A.3"],
      subDomain: "operations-algebraic-thinking",
      universeRefs: ["u.math.ccss.k-oa-a-4"],
      evidenceStatements: [
        "Given 1 to 9 counters on a ten frame, fills the empty spaces and names or selects how many more were needed to make 10",
        "Records a make-ten pair with objects, a drawing, or an equation such as 6 + 4 = 10",
      ],
    },

    // Measurement & Data
    {
      id: "ccss-math.K.MD.A.2",
      title: "Compare two objects directly",
      description: "I can put two objects side by side and show which one has more of something, like being longer.",
      subject: "math",
      gradeBand: "K",
      frameworkRefs: [{ framework: "CCSS-Math", code: "K.MD.A.2" }],
      prerequisites: [],
      subDomain: "measurement-data",
      universeRefs: ["u.math.ccss.k-md-a-2"],
      evidenceStatements: [
        "Places two objects side by side with their ends lined up and points to the longer one and the shorter one",
        "Compares two objects on another shared attribute, such as heavier and lighter with hands or a balance, and shows which has more of it",
      ],
      // Graph-local entry point: the true prerequisite
      // (ccss-math.K.MD.A.1, naming measurable attributes) lives in the
      // attested ccss-math-k graph.
      entryPoint: true,
    },

    // Geometry
    {
      id: "ccss-math.K.G.A.2",
      title: "Name shapes in any size or position",
      description: "I can name a shape even when it is big, small, turned, or flipped.",
      subject: "math",
      gradeBand: "K",
      frameworkRefs: [{ framework: "CCSS-Math", code: "K.G.A.2" }],
      prerequisites: [],
      subDomain: "geometry-k5",
      universeRefs: ["u.math.ccss.k-g-a-2"],
      evidenceStatements: [
        "Points to or names a shape shown rotated or in an unusual size, such as a triangle balancing on its tip",
        "Finds every example of a named shape in a mixed set where sizes and orientations vary",
      ],
      // Graph-local entry point: the true prerequisite
      // (ccss-math.K.G.A.1, naming shapes) lives in the attested
      // ccss-math-k graph.
      entryPoint: true,
    },
    {
      id: "ccss-math.K.G.A.3",
      title: "Tell flat shapes from solid shapes",
      description: "I can show which shapes are flat and which are solid.",
      subject: "math",
      gradeBand: "K",
      frameworkRefs: [{ framework: "CCSS-Math", code: "K.G.A.3" }],
      prerequisites: ["ccss-math.K.G.A.2"],
      subDomain: "geometry-k5",
      universeRefs: ["u.math.ccss.k-g-a-3"],
      evidenceStatements: [
        "Sorts a mixed set of shape cards and blocks into a flat (two-dimensional) group and a solid (three-dimensional) group",
        "Points to a flat shape and to a solid shape when each kind is asked for",
      ],
    },
    {
      id: "ccss-math.K.G.B.5",
      title: "Build and draw shapes",
      description: "I can make shapes out of materials and draw them myself.",
      subject: "math",
      gradeBand: "K",
      frameworkRefs: [{ framework: "CCSS-Math", code: "K.G.B.5" }],
      prerequisites: ["ccss-math.K.G.A.2"],
      subDomain: "geometry-k5",
      universeRefs: ["u.math.ccss.k-g-b-5"],
      evidenceStatements: [
        "Builds a named shape from materials such as sticks, straws, or clay balls, with the right number of sides or faces",
        "Draws a recognizable named shape, such as a triangle with three straight sides that meet",
      ],
    },

    // ---- Grade 1 ----
    // Operations & Algebraic Thinking
    {
      id: "ccss-math.1.OA.C.5",
      title: "Count on and count back to solve",
      description: "I can count on or count back to add or subtract a small number.",
      subject: "math",
      gradeBand: "1",
      frameworkRefs: [{ framework: "CCSS-Math", code: "1.OA.C.5" }],
      prerequisites: ["ccss-math.K.CC.B.4c"],
      subDomain: "operations-algebraic-thinking",
      universeRefs: ["u.math.ccss.1-oa-c-5"],
      evidenceStatements: [
        "Adds 1, 2, or 3 to a number within 20 by counting on from the larger addend, showing each step with fingers, objects, or a number line",
        "Subtracts 1, 2, or 3 by counting back, showing each step on objects or a number line",
      ],
    },
    {
      id: "ccss-math.1.OA.B.3",
      title: "Swap and group addends to add",
      description: "I can switch or group the numbers I am adding to make the problem easier.",
      subject: "math",
      gradeBand: "1",
      frameworkRefs: [{ framework: "CCSS-Math", code: "1.OA.B.3" }],
      prerequisites: ["ccss-math.1.OA.C.5"],
      subDomain: "operations-algebraic-thinking",
      universeRefs: ["u.math.ccss.1-oa-b-3"],
      evidenceStatements: [
        "Shows with objects or a drawing that two addends give the same total in either order, then uses the easier order to solve",
        "Groups three addends so two of them make a ten first, such as combining 6 and 4 before adding 2",
      ],
    },
    {
      id: "ccss-math.1.OA.B.4",
      title: "Subtract by finding the missing addend",
      description: "I can turn a take-away problem into a what-do-I-add question.",
      subject: "math",
      gradeBand: "1",
      frameworkRefs: [{ framework: "CCSS-Math", code: "1.OA.B.4" }],
      prerequisites: ["ccss-math.K.OA.A.4"],
      subDomain: "operations-algebraic-thinking",
      universeRefs: ["u.math.ccss.1-oa-b-4"],
      evidenceStatements: [
        "Restates a subtraction such as 10 - 8 as a missing-addend question (8 plus what makes 10?) and shows the answer with counters or a drawing",
      ],
    },
    {
      id: "ccss-math.1.OA.C.6",
      title: "Add and subtract within 20 with strategies",
      description: "I can use making ten and facts I already know to add and subtract up to 20.",
      subject: "math",
      gradeBand: "1",
      frameworkRefs: [{ framework: "CCSS-Math", code: "1.OA.C.6" }],
      prerequisites: ["ccss-math.K.OA.A.4", "ccss-math.1.OA.C.5"],
      subDomain: "operations-algebraic-thinking",
      universeRefs: ["u.math.ccss.1-oa-c-6"],
      evidenceStatements: [
        "Solves an addition within 20 by making a ten first and shows the steps on a ten frame or drawing, such as 8 + 6 as 8 + 2 + 4",
        "Uses a known fact to solve a related one, such as using 6 + 6 to find 6 + 7 or 13 - 4 from 9 + 4",
        "Gives, shows, or selects sums and differences within 10 from memory or an efficient strategy, at the learner's own pace",
      ],
    },
    {
      id: "ccss-math.1.OA.A.2",
      title: "Solve stories with three addends",
      description: "I can solve a story about three groups joining together, with totals up to 20.",
      subject: "math",
      gradeBand: "1",
      frameworkRefs: [{ framework: "CCSS-Math", code: "1.OA.A.2" }],
      prerequisites: ["ccss-math.1.OA.B.3", "ccss-math.1.OA.C.6"],
      subDomain: "operations-algebraic-thinking",
      universeRefs: ["u.math.ccss.1-oa-a-2"],
      evidenceStatements: [
        "Models a story with three addends using objects or a drawing and writes or selects an equation with a symbol for the unknown total",
        "Chooses which two of the three addends to combine first and finds the total within 20",
      ],
    },
    {
      id: "ccss-math.1.OA.D.7",
      title: "Know what the equal sign means",
      description: "I can tell when the two sides of an equation show the same amount.",
      subject: "math",
      gradeBand: "1",
      frameworkRefs: [{ framework: "CCSS-Math", code: "1.OA.D.7" }],
      prerequisites: ["ccss-math.1.OA.C.6"],
      subDomain: "operations-algebraic-thinking",
      universeRefs: ["u.math.ccss.1-oa-d-7"],
      evidenceStatements: [
        "Sorts equations such as 6 = 6, 7 = 8 - 1, and 5 + 2 = 2 + 5 into true and false groups and shows why with objects or a drawing",
      ],
    },
    {
      id: "ccss-math.1.OA.D.8",
      title: "Find the missing number in an equation",
      description: "I can find the number that makes an addition or subtraction equation true.",
      subject: "math",
      gradeBand: "1",
      frameworkRefs: [{ framework: "CCSS-Math", code: "1.OA.D.8" }],
      prerequisites: ["ccss-math.1.OA.B.4", "ccss-math.1.OA.D.7"],
      subDomain: "operations-algebraic-thinking",
      universeRefs: ["u.math.ccss.1-oa-d-8"],
      evidenceStatements: [
        "Given an equation with one missing whole number in any position, such as 8 + ? = 11 or ? - 3 = 6, builds or selects the number that makes it true",
      ],
    },

    // Number & Operations in Base Ten
    {
      id: "ccss-math.1.NBT.A.1",
      title: "Count, read, and write numbers to 120",
      description: "I can keep counting up to 120 from any number, read the numerals, and write or build them.",
      subject: "math",
      gradeBand: "1",
      frameworkRefs: [{ framework: "CCSS-Math", code: "1.NBT.A.1" }],
      prerequisites: ["ccss-math.K.CC.B.4c"],
      subDomain: "place-value-base-ten",
      universeRefs: ["u.math.ccss.1-nbt-a-1"],
      evidenceStatements: [
        "Starting at any number under 120, continues the count forward at least ten more numbers aloud, by sign, or on an AAC device",
        "Writes, builds, or selects numerals through 120 and matches a numeral to a counted group of objects",
      ],
    },
    {
      id: "ccss-math.1.NBT.B.2b",
      title: "Read teen numerals as one ten and extra ones",
      description: "I can show what each digit of a teen number means: one ten and some leftover ones.",
      subject: "math",
      gradeBand: "1",
      frameworkRefs: [{ framework: "CCSS-Math", code: "1.NBT.B.2b" }],
      prerequisites: ["ccss-math.1.NBT.A.1"],
      subDomain: "place-value-base-ten",
      universeRefs: ["u.math.ccss.1-nbt-b-2b"],
      evidenceStatements: [
        "Matches the digits of a teen numeral to a base-ten model, pointing to the 1 as one bundled ten and the other digit as the loose ones",
        "Builds any number from 11 to 19 with one ten-rod and the right number of ones, without counting the ten out by ones",
      ],
    },
    {
      id: "ccss-math.1.NBT.B.2c",
      title: "See decade numbers as whole tens",
      description: "I can show that numbers like 30 and 70 are made only of tens, with nothing left over.",
      subject: "math",
      gradeBand: "1",
      frameworkRefs: [{ framework: "CCSS-Math", code: "1.NBT.B.2c" }],
      prerequisites: ["ccss-math.1.NBT.A.1"],
      subDomain: "place-value-base-ten",
      universeRefs: ["u.math.ccss.1-nbt-b-2c"],
      evidenceStatements: [
        "Builds a named decade number from 10 to 90 out of ten-bundles only and states or selects how many tens it has",
        "Matches a decade numeral to its base-ten model and shows that the 0 digit means zero loose ones",
      ],
    },
    {
      id: "ccss-math.1.NBT.B.3",
      title: "Compare two-digit numbers",
      description: "I can use tens and ones to decide which of two numbers is bigger and record it with >, =, or <.",
      subject: "math",
      gradeBand: "1",
      frameworkRefs: [{ framework: "CCSS-Math", code: "1.NBT.B.3" }],
      prerequisites: ["ccss-math.1.NBT.B.2b", "ccss-math.1.NBT.B.2c"],
      subDomain: "place-value-base-ten",
      universeRefs: ["u.math.ccss.1-nbt-b-3"],
      evidenceStatements: [
        "Compares two two-digit numbers by looking at the tens digits first, then the ones when the tens match, with or without base-ten models",
        "Writes or selects the correct symbol (>, =, or <) for a pair of two-digit numbers and shows the comparison with a model when asked",
      ],
    },
    {
      id: "ccss-math.1.NBT.C.5",
      title: "Find 10 more and 10 less in your head",
      description: "I can name the number that is 10 more or 10 less without counting every one.",
      subject: "math",
      gradeBand: "1",
      frameworkRefs: [{ framework: "CCSS-Math", code: "1.NBT.C.5" }],
      prerequisites: ["ccss-math.1.NBT.B.2c"],
      subDomain: "place-value-base-ten",
      universeRefs: ["u.math.ccss.1-nbt-c-5"],
      evidenceStatements: [
        "Given any two-digit number, names, signs, or selects the number that is 10 more and the number that is 10 less without counting by ones",
        "Shows or tells that only the tens digit changed, using a model if helpful",
      ],
    },
    {
      id: "ccss-math.1.NBT.C.6",
      title: "Subtract tens from tens",
      description: "I can take whole tens away from a decade number and show how it works.",
      subject: "math",
      gradeBand: "1",
      frameworkRefs: [{ framework: "CCSS-Math", code: "1.NBT.C.6" }],
      prerequisites: ["ccss-math.1.NBT.C.5"],
      subDomain: "place-value-base-ten",
      universeRefs: ["u.math.ccss.1-nbt-c-6"],
      evidenceStatements: [
        "Subtracts one multiple of 10 from another within 10 to 90 using ten-rods, drawings, or a hundred chart, and records the difference",
        "Shows or tells the subtraction as removing whole tens, such as 70 - 30 being 7 tens take away 3 tens",
      ],
    },

    // Measurement & Data
    {
      // The attested ccss-math.1.NBT.C.4 skill teaches only "two-digit
      // plus a multiple of ten"; the universe entry also requires
      // two-digit plus one-digit with regrouping. That remainder lives
      // here as a draft skill so the entry is covered honestly without
      // widening the attested skill's evidence (scope conflict recorded
      // in the SME sheet).
      id: "ccss-math.1.NBT.C.4.regrouping",
      title: "Add a one-digit number with regrouping",
      description: "I can add a one-digit number to a two-digit number, trading ten ones for a new ten when I need to.",
      subject: "math",
      gradeBand: "1",
      frameworkRefs: [{ framework: "CCSS-Math", code: "1.NBT.C.4" }],
      prerequisites: ["ccss-math.1.NBT.B.2b"],
      subDomain: "place-value-base-ten",
      universeRefs: ["u.math.ccss.1-nbt-c-4"],
      evidenceStatements: [
        "Adds a two-digit and a one-digit number within 100 with base-ten models or drawings, trading ten ones for one ten when needed",
        "Shows or explains why the tens digit changes when the ones add past ten",
      ],
    },
    {
      id: "ccss-math.1.MD.A.1",
      title: "Order lengths and compare through a third object",
      description: "I can put three things in order by length and use a helper object to compare two things.",
      subject: "math",
      gradeBand: "1",
      frameworkRefs: [{ framework: "CCSS-Math", code: "1.MD.A.1" }],
      prerequisites: ["ccss-math.K.MD.A.2"],
      subDomain: "measurement-data",
      universeRefs: ["u.math.ccss.1-md-a-1"],
      evidenceStatements: [
        "Arranges three objects from shortest to longest or longest to shortest",
        "Decides which of two objects that cannot be placed side by side is longer by comparing each one to a third object, such as a string",
      ],
    },
    {
      id: "ccss-math.1.MD.A.2",
      title: "Measure length with repeated units",
      description: "I can find how long something is by lining up same-size units from end to end.",
      subject: "math",
      gradeBand: "1",
      frameworkRefs: [{ framework: "CCSS-Math", code: "1.MD.A.2" }],
      prerequisites: ["ccss-math.1.MD.A.1"],
      subDomain: "measurement-data",
      universeRefs: ["u.math.ccss.1-md-a-2"],
      evidenceStatements: [
        "Lays copies of one same-size unit end to end along an object with no gaps or overlaps and counts or selects how many units long it is",
        "Spots and fixes a measuring mistake such as a gap, an overlap, or mixed-size units",
      ],
    },
    {
      id: "ccss-math.1.MD.C.4",
      title: "Ask and answer questions about sorted data",
      description: "I can show data in up to three groups and answer questions about the counts.",
      subject: "math",
      gradeBand: "1",
      frameworkRefs: [{ framework: "CCSS-Math", code: "1.MD.C.4" }],
      prerequisites: ["ccss-math.K.CC.B.4b"],
      subDomain: "measurement-data",
      universeRefs: ["u.math.ccss.1-md-c-4"],
      evidenceStatements: [
        "Sorts or tallies a small data set into up to three categories and shows how many are in each",
        "Answers or selects answers for questions about the total, each category's count, and how many more or fewer one category has than another",
      ],
    },

    // Geometry
    {
      id: "ccss-math.1.G.A.1",
      title: "Sort shapes by what really defines them",
      description: "I can tell which features make a shape what it is, and make shapes that have them.",
      subject: "math",
      gradeBand: "1",
      frameworkRefs: [{ framework: "CCSS-Math", code: "1.G.A.1" }],
      prerequisites: ["ccss-math.K.G.A.2", "ccss-math.K.G.B.5"],
      subDomain: "geometry-k5",
      universeRefs: ["u.math.ccss.1-g-a-1"],
      evidenceStatements: [
        "Sorts shape cards by defining attributes such as the number of sides or being closed, not by color, size, or orientation",
        "Builds or draws a shape that has a given set of defining attributes, such as a closed shape with exactly four sides",
      ],
    },
    {
      id: "ccss-math.1.G.A.3",
      title: "Make halves and fourths of shapes",
      description: "I can cut or fold a circle or rectangle into halves or fourths and use those words for the equal pieces.",
      subject: "math",
      gradeBand: "1",
      frameworkRefs: [{ framework: "CCSS-Math", code: "1.G.A.3" }],
      prerequisites: ["ccss-math.K.G.A.2"],
      subDomain: "geometry-k5",
      universeRefs: ["u.math.ccss.1-g-a-3"],
      evidenceStatements: [
        "Folds, cuts, or draws lines to split a circle or rectangle into two or four equal shares and points to one half or one fourth when asked",
        "Shows with two same-size shapes that cutting into four shares makes each share smaller than cutting into two",
      ],
    },
  ],
};
