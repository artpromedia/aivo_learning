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

    // ---- Grade 2 ----
    // Operations & Algebraic Thinking
    {
      id: "ccss-math.2.OA.A.1",
      title: "Solve one- and two-step story problems",
      description: "I can work out story problems that take one or two steps, using numbers up to 100.",
      subject: "math",
      gradeBand: "2",
      frameworkRefs: [{ framework: "CCSS-Math", code: "2.OA.A.1" }],
      prerequisites: ["ccss-math.1.OA.A.2", "ccss-math.1.OA.D.8"],
      subDomain: "operations-algebraic-thinking",
      universeRefs: ["u.math.ccss.2-oa-a-1"],
      evidenceStatements: [
        "Models a one-step story of any type (add to, take from, put together, take apart, compare) within 100 with a drawing or an equation using a symbol for the unknown, and solves it",
        "Breaks a two-step story into its two actions, solves each step, and shows how the steps connect",
      ],
    },
    {
      id: "ccss-math.2.OA.C.3",
      title: "Odd or even",
      description: "I can find out whether a group of things is odd or even, and split an even number into two equal parts.",
      subject: "math",
      gradeBand: "2",
      frameworkRefs: [{ framework: "CCSS-Math", code: "2.OA.C.3" }],
      prerequisites: ["ccss-math.1.OA.C.6"],
      subDomain: "operations-algebraic-thinking",
      universeRefs: ["u.math.ccss.2-oa-c-3"],
      evidenceStatements: [
        "Pairs up to 20 objects two by two and says, signs, or selects odd when one is left over and even when none is",
        "Writes or builds an equation that shows an even number as two equal addends, such as 14 = 7 + 7",
      ],
    },
    {
      id: "ccss-math.2.OA.C.4",
      title: "Add equal rows in an array",
      description: "I can find how many are in rows of equal groups by adding the rows together.",
      subject: "math",
      gradeBand: "2",
      frameworkRefs: [{ framework: "CCSS-Math", code: "2.OA.C.4" }],
      prerequisites: ["ccss-math.2.OA.C.3"],
      subDomain: "operations-algebraic-thinking",
      universeRefs: ["u.math.ccss.2-oa-c-4"],
      evidenceStatements: [
        "Counts the total in a rectangular array of up to 5 rows and 5 columns by adding the number in each row or each column",
        "Writes or selects the matching repeated-addition equation, such as 4 + 4 + 4 = 12 for 3 rows of 4",
      ],
    },

    // Number & Operations in Base Ten
    {
      // Lettered part of 2.NBT.A.1: bundling ten tens into one hundred is
      // its own instructional moment, not taught by the attested parent's
      // read-and-write-numbers description.
      id: "ccss-math.2.NBT.A.1a",
      title: "Ten tens make one hundred",
      description: "I can bundle ten groups of ten into one hundred and show that both are the same amount.",
      subject: "math",
      gradeBand: "2",
      frameworkRefs: [{ framework: "CCSS-Math", code: "2.NBT.A.1a" }],
      prerequisites: ["ccss-math.1.NBT.B.2c"],
      subDomain: "place-value-base-ten",
      universeRefs: ["u.math.ccss.2-nbt-a-1a"],
      evidenceStatements: [
        "Groups ten ten-rods into one hundred-flat and shows that the flat and the ten rods match in amount",
        "States or selects that one hundred holds ten tens when shown a base-ten model",
      ],
    },
    {
      id: "ccss-math.2.NBT.A.1b",
      title: "Count whole hundreds",
      description: "I can show that numbers like 300 and 800 are made only of hundreds, with zero tens and zero ones.",
      subject: "math",
      gradeBand: "2",
      frameworkRefs: [{ framework: "CCSS-Math", code: "2.NBT.A.1b" }],
      prerequisites: ["ccss-math.2.NBT.A.1a"],
      subDomain: "place-value-base-ten",
      universeRefs: ["u.math.ccss.2-nbt-a-1b"],
      evidenceStatements: [
        "Builds a named whole-hundred number from 100 to 900 out of hundred-flats only and states or selects how many hundreds it has",
        "Matches a whole-hundred numeral to its model and shows that its 0 digits mean no loose tens or ones",
      ],
    },
    {
      id: "ccss-math.2.NBT.A.2",
      title: "Count and skip-count within 1000",
      description: "I can count up through 1000 and jump-count by fives, tens, and hundreds.",
      subject: "math",
      gradeBand: "2",
      frameworkRefs: [{ framework: "CCSS-Math", code: "2.NBT.A.2" }],
      prerequisites: ["ccss-math.1.NBT.A.1", "ccss-math.1.NBT.C.5"],
      subDomain: "place-value-base-ten",
      universeRefs: ["u.math.ccss.2-nbt-a-2"],
      evidenceStatements: [
        "Continues a count forward within 1000 from any given number, aloud, by sign, or on an AAC device, at least ten numbers on",
        "Skip-counts by 5s or 10s starting from a multiple of that number, and by 100s from any whole hundred",
      ],
    },
    {
      id: "ccss-math.2.NBT.A.3",
      title: "Read and write numbers three ways",
      description: "I can show a number up to 1000 as a numeral, in words, and as hundreds plus tens plus ones.",
      subject: "math",
      gradeBand: "2",
      frameworkRefs: [{ framework: "CCSS-Math", code: "2.NBT.A.3" }],
      prerequisites: ["ccss-math.2.NBT.A.1b"],
      subDomain: "place-value-base-ten",
      universeRefs: ["u.math.ccss.2-nbt-a-3"],
      evidenceStatements: [
        "Writes or selects the numeral, the number name, and the expanded form (such as 400 + 20 + 7) for the same three-digit number",
        "Converts between any two of the three forms when given one of them",
      ],
    },
    {
      id: "ccss-math.2.NBT.A.4",
      title: "Compare three-digit numbers",
      description: "I can decide which of two three-digit numbers is greater by checking hundreds first, then tens, then ones.",
      subject: "math",
      gradeBand: "2",
      frameworkRefs: [{ framework: "CCSS-Math", code: "2.NBT.A.4" }],
      prerequisites: ["ccss-math.2.NBT.A.3", "ccss-math.1.NBT.B.3"],
      subDomain: "place-value-base-ten",
      universeRefs: ["u.math.ccss.2-nbt-a-4"],
      evidenceStatements: [
        "Compares two three-digit numbers digit by digit from the hundreds place and records the result with >, =, or <",
        "Explains or shows with models why a number with more hundreds is greater even when its tens and ones digits are smaller",
      ],
    },
    {
      id: "ccss-math.2.NBT.B.6",
      title: "Add several two-digit numbers",
      description: "I can add three or four two-digit numbers by grouping tens and ones in helpful ways.",
      subject: "math",
      gradeBand: "2",
      frameworkRefs: [{ framework: "CCSS-Math", code: "2.NBT.B.6" }],
      prerequisites: ["ccss-math.1.NBT.C.4.regrouping", "ccss-math.1.OA.B.3"],
      subDomain: "place-value-base-ten",
      universeRefs: ["u.math.ccss.2-nbt-b-6"],
      evidenceStatements: [
        "Adds up to four two-digit numbers, grouping addends whose ones make a ten first, and records the steps",
        "Shows the same total found two different ways, such as adding all the tens then all the ones versus pairing numbers first",
      ],
    },
    {
      id: "ccss-math.2.NBT.B.7",
      title: "Add and subtract within 1000 with models",
      description: "I can use base-ten pieces or drawings to add and subtract numbers up to 1000.",
      subject: "math",
      gradeBand: "2",
      frameworkRefs: [{ framework: "CCSS-Math", code: "2.NBT.B.7" }],
      prerequisites: ["ccss-math.2.NBT.A.1a", "ccss-math.1.NBT.C.4.regrouping"],
      subDomain: "place-value-base-ten",
      universeRefs: ["u.math.ccss.2-nbt-b-7"],
      evidenceStatements: [
        "Adds two numbers within 1000 with base-ten materials or drawings, composing a new ten or hundred when needed, and records the sum",
        "Subtracts within 1000 with materials or drawings, decomposing a ten or hundred when needed, and tells or shows what was traded",
      ],
    },
    {
      id: "ccss-math.2.NBT.B.8",
      title: "Mental jumps of 10 and 100",
      description: "I can add or take away 10 or 100 in my head from any number between 100 and 900.",
      subject: "math",
      gradeBand: "2",
      frameworkRefs: [{ framework: "CCSS-Math", code: "2.NBT.B.8" }],
      prerequisites: ["ccss-math.1.NBT.C.5", "ccss-math.2.NBT.A.1a"],
      subDomain: "place-value-base-ten",
      universeRefs: ["u.math.ccss.2-nbt-b-8"],
      evidenceStatements: [
        "Names, signs, or selects the result of adding or subtracting 10 to or from a three-digit number without counting by ones",
        "Names, signs, or selects the result of adding or subtracting 100, and tells or shows which digit changed",
      ],
    },
    {
      id: "ccss-math.2.NBT.B.9",
      title: "Explain why a strategy works",
      description: "I can use what each digit means to explain why my adding or subtracting method gives a correct answer.",
      subject: "math",
      gradeBand: "2",
      frameworkRefs: [{ framework: "CCSS-Math", code: "2.NBT.B.9" }],
      prerequisites: ["ccss-math.2.NBT.B.7"],
      subDomain: "place-value-base-ten",
      universeRefs: ["u.math.ccss.2-nbt-b-9"],
      evidenceStatements: [
        "Explains with words, models, or drawings why composing a ten during addition keeps the total the same",
        "Justifies one strategy on a specific problem by linking each step to hundreds, tens, and ones",
      ],
    },

    // Measurement & Data
    {
      id: "ccss-math.2.MD.A.2",
      title: "Same length, different units",
      description: "I can measure one object with two kinds of units and tell why the numbers come out different.",
      subject: "math",
      gradeBand: "2",
      frameworkRefs: [{ framework: "CCSS-Math", code: "2.MD.A.2" }],
      prerequisites: ["ccss-math.1.MD.A.2"],
      subDomain: "measurement-data",
      universeRefs: ["u.math.ccss.2-md-a-2"],
      evidenceStatements: [
        "Measures the same object in two different length units, such as centimeters and then inches, and records both measurements",
        "Tells or shows that the smaller unit gives the larger count, using the two measurements as evidence",
      ],
    },
    {
      id: "ccss-math.2.MD.A.3",
      title: "Estimate before measuring",
      description: "I can make a sensible guess about how long something is before I check it.",
      subject: "math",
      gradeBand: "2",
      frameworkRefs: [{ framework: "CCSS-Math", code: "2.MD.A.3" }],
      prerequisites: ["ccss-math.2.MD.A.2"],
      subDomain: "measurement-data",
      universeRefs: ["u.math.ccss.2-md-a-3"],
      evidenceStatements: [
        "Gives a reasonable length estimate for an everyday object in inches, feet, centimeters, or meters, using a known benchmark such as a finger width or a door height",
        "Checks the estimate by measuring and says, signs, or shows whether it was close",
      ],
    },
    {
      id: "ccss-math.2.MD.A.4",
      title: "How much longer?",
      description: "I can measure two things and say exactly how many units longer one is than the other.",
      subject: "math",
      gradeBand: "2",
      frameworkRefs: [{ framework: "CCSS-Math", code: "2.MD.A.4" }],
      prerequisites: ["ccss-math.1.MD.A.2"],
      subDomain: "measurement-data",
      universeRefs: ["u.math.ccss.2-md-a-4"],
      evidenceStatements: [
        "Measures two objects in the same standard unit and finds the difference between their lengths",
        "States, signs, or selects the comparison in full, naming which object is longer and by how many units",
      ],
    },
    {
      id: "ccss-math.2.MD.B.5",
      title: "Length story problems",
      description: "I can solve stories about adding or taking away lengths, with numbers up to 100.",
      subject: "math",
      gradeBand: "2",
      frameworkRefs: [{ framework: "CCSS-Math", code: "2.MD.B.5" }],
      prerequisites: ["ccss-math.2.MD.A.4", "ccss-math.2.OA.A.1"],
      subDomain: "measurement-data",
      universeRefs: ["u.math.ccss.2-md-b-5"],
      evidenceStatements: [
        "Draws a picture or diagram for a length story within 100, such as a piece cut from a longer ribbon, and solves it",
        "Writes or selects an equation with a symbol for the unknown length and finds its value",
      ],
    },
    {
      id: "ccss-math.2.MD.B.6",
      title: "Numbers as hops on a number line",
      description: "I can place whole numbers on an evenly spaced number line and use hops on it to add and subtract.",
      subject: "math",
      gradeBand: "2",
      frameworkRefs: [{ framework: "CCSS-Math", code: "2.MD.B.6" }],
      prerequisites: ["ccss-math.1.MD.A.2", "ccss-math.1.NBT.A.1"],
      subDomain: "measurement-data",
      universeRefs: ["u.math.ccss.2-md-b-6"],
      evidenceStatements: [
        "Marks given whole numbers within 100 at the right spots on a number line whose points are equally spaced from 0",
        "Shows an addition or subtraction within 100 as hops along the number line and names where the hops land",
      ],
    },
    {
      id: "ccss-math.2.MD.C.7",
      title: "Time to five minutes",
      description: "I can read and set clocks to the nearest five minutes and tell whether a time is a.m. or p.m.",
      subject: "math",
      gradeBand: "2",
      frameworkRefs: [{ framework: "CCSS-Math", code: "2.MD.C.7" }],
      // In-graph prerequisite is skip-counting by fives; the hour/half-hour
      // time skill (ccss-math.1.MD.B.3) lives in the attested ccss-math-1-8
      // graph, noted in the SME sheet.
      prerequisites: ["ccss-math.2.NBT.A.2"],
      subDomain: "measurement-data",
      universeRefs: ["u.math.ccss.2-md-c-7"],
      evidenceStatements: [
        "Reads an analog clock to the nearest five minutes by skip-counting the minute marks by fives and states, signs, or selects the time",
        "Matches a time to a.m. or p.m. given a daily activity, and writes or sets a named time on an analog or digital clock",
      ],
    },
    {
      id: "ccss-math.2.MD.C.8",
      title: "Count money to solve problems",
      description: "I can figure out amounts of money with bills and coins and write them with the right symbols.",
      subject: "math",
      gradeBand: "2",
      frameworkRefs: [{ framework: "CCSS-Math", code: "2.MD.C.8" }],
      prerequisites: ["ccss-math.2.NBT.A.2", "ccss-math.2.OA.A.1"],
      subDomain: "measurement-data",
      universeRefs: ["u.math.ccss.2-md-c-8"],
      evidenceStatements: [
        "Finds the total value of a mixed set of dollar bills, quarters, dimes, nickels, and pennies, counting same-kind coins by fives or tens",
        "Solves a one-step money story, such as how many cents are left after buying an item, and records the answer with the $ or ¢ symbol",
      ],
    },
    {
      id: "ccss-math.2.MD.D.9",
      title: "Show measurements on a line plot",
      description: "I can measure a set of objects and mark each length on a line plot.",
      subject: "math",
      gradeBand: "2",
      frameworkRefs: [{ framework: "CCSS-Math", code: "2.MD.D.9" }],
      prerequisites: ["ccss-math.1.MD.A.2", "ccss-math.1.MD.C.4"],
      subDomain: "measurement-data",
      universeRefs: ["u.math.ccss.2-md-d-9"],
      evidenceStatements: [
        "Measures several objects to the nearest whole unit and records each measurement",
        "Builds a line plot on a whole-number scale with one mark per object and answers which length came up most often",
      ],
    },
    {
      id: "ccss-math.2.MD.D.10",
      title: "Picture graphs and bar graphs",
      description: "I can turn data into a picture graph or a bar graph and answer questions from it.",
      subject: "math",
      gradeBand: "2",
      frameworkRefs: [{ framework: "CCSS-Math", code: "2.MD.D.10" }],
      prerequisites: ["ccss-math.1.MD.C.4"],
      subDomain: "measurement-data",
      universeRefs: ["u.math.ccss.2-md-d-10"],
      evidenceStatements: [
        "Builds a picture graph or single-unit bar graph for a data set with up to four categories, labeling the categories and counts",
        "Uses a bar graph to answer put-together, take-apart, and compare questions, such as how many more one category has than another",
      ],
    },

    // Geometry
    {
      id: "ccss-math.2.G.A.2",
      title: "Cover a rectangle with squares",
      description: "I can fill a rectangle with same-size squares in rows and columns and count them all.",
      subject: "math",
      gradeBand: "2",
      frameworkRefs: [{ framework: "CCSS-Math", code: "2.G.A.2" }],
      prerequisites: ["ccss-math.1.G.A.3", "ccss-math.2.OA.C.4"],
      subDomain: "geometry-k5",
      universeRefs: ["u.math.ccss.2-g-a-2"],
      evidenceStatements: [
        "Partitions or tiles a rectangle into equal rows and columns of same-size squares with no gaps or overlaps",
        "Finds the total number of squares by counting or by adding the number in each row",
      ],
    },
    {
      id: "ccss-math.2.G.A.3",
      title: "Halves, thirds, and fourths of shapes",
      description: "I can share a circle or rectangle into thirds as well as halves and fourths, and show that equal shares do not have to look alike.",
      subject: "math",
      gradeBand: "2",
      frameworkRefs: [{ framework: "CCSS-Math", code: "2.G.A.3" }],
      prerequisites: ["ccss-math.1.G.A.3"],
      subDomain: "geometry-k5",
      universeRefs: ["u.math.ccss.2-g-a-3"],
      evidenceStatements: [
        "Partitions a circle or rectangle into halves, thirds, or fourths and names one share with words such as a third of",
        "Shows two ways to cut the same rectangle into fourths, with differently shaped pieces that are still equal shares, and describes the whole as four fourths",
      ],
    },

    // ---- Grade 3 ----
    // Operations & Algebraic Thinking
    {
      id: "ccss-math.3.OA.A.2",
      title: "What division means",
      description: "I can show what a division answer stands for: the size of each share or the number of shares.",
      subject: "math",
      gradeBand: "3",
      frameworkRefs: [{ framework: "CCSS-Math", code: "3.OA.A.2" }],
      prerequisites: ["ccss-math.2.OA.C.4"],
      subDomain: "operations-algebraic-thinking",
      universeRefs: ["u.math.ccss.3-oa-a-2"],
      evidenceStatements: [
        "Deals a set of objects into a given number of equal shares and names the quotient as the size of one share",
        "Makes groups of a given size from a set and names the quotient as the number of groups made",
      ],
    },
    {
      id: "ccss-math.3.OA.A.3",
      title: "Multiply and divide in story problems",
      description: "I can solve stories about equal groups, rows and columns, or measured amounts by multiplying or dividing.",
      subject: "math",
      gradeBand: "3",
      frameworkRefs: [{ framework: "CCSS-Math", code: "3.OA.A.3" }],
      prerequisites: ["ccss-math.3.OA.A.2", "ccss-math.2.OA.C.4"],
      subDomain: "operations-algebraic-thinking",
      universeRefs: ["u.math.ccss.3-oa-a-3"],
      evidenceStatements: [
        "Models an equal-groups, array, or measurement story within 100 with objects, a drawing, or an equation using a symbol for the unknown",
        "Chooses multiplication or division to match the story and explains or shows why that operation fits",
      ],
    },
    {
      id: "ccss-math.3.OA.A.4",
      title: "Missing numbers in multiplication and division",
      description: "I can figure out the unknown number that makes a multiplication or division equation true.",
      subject: "math",
      gradeBand: "3",
      frameworkRefs: [{ framework: "CCSS-Math", code: "3.OA.A.4" }],
      prerequisites: ["ccss-math.3.OA.A.2", "ccss-math.1.OA.D.8"],
      subDomain: "operations-algebraic-thinking",
      universeRefs: ["u.math.ccss.3-oa-a-4"],
      evidenceStatements: [
        "Given an equation such as 8 x ? = 48 or ? / 6 = 7 with the unknown in any position, builds or selects the number that makes it true",
      ],
    },
    {
      id: "ccss-math.3.OA.B.5",
      title: "Rearrange factors to make multiplying easier",
      description: "I can swap, regroup, or split the numbers I am multiplying and still get the same answer.",
      subject: "math",
      gradeBand: "3",
      frameworkRefs: [{ framework: "CCSS-Math", code: "3.OA.B.5" }],
      prerequisites: ["ccss-math.3.OA.A.2"],
      subDomain: "operations-algebraic-thinking",
      universeRefs: ["u.math.ccss.3-oa-b-5"],
      evidenceStatements: [
        "Shows with an array or grouping that two factors give the same product in either order, then uses the easier order",
        "Splits one factor to simplify a product, such as finding 7 x 6 from 7 x 5 plus 7 x 1, and shows the split with a model",
      ],
    },
    {
      id: "ccss-math.3.OA.B.6",
      title: "Divide by finding the missing factor",
      description: "I can turn a division question into a multiplication question with a missing factor.",
      subject: "math",
      gradeBand: "3",
      frameworkRefs: [{ framework: "CCSS-Math", code: "3.OA.B.6" }],
      prerequisites: ["ccss-math.3.OA.A.4"],
      subDomain: "operations-algebraic-thinking",
      universeRefs: ["u.math.ccss.3-oa-b-6"],
      evidenceStatements: [
        "Restates a division such as 32 / 8 as the missing-factor question 8 times what makes 32, and shows the answer with a model or known fact",
      ],
    },
    {
      id: "ccss-math.3.OA.C.7",
      title: "Know multiplication and division facts within 100",
      description: "I can multiply and divide within 100 using facts I know and strategies that connect them.",
      subject: "math",
      gradeBand: "3",
      frameworkRefs: [{ framework: "CCSS-Math", code: "3.OA.C.7" }],
      prerequisites: ["ccss-math.3.OA.B.5", "ccss-math.3.OA.B.6"],
      subDomain: "operations-algebraic-thinking",
      universeRefs: ["u.math.ccss.3-oa-c-7"],
      evidenceStatements: [
        "Gives, shows, or selects products and quotients within 100 using the relationship between multiplication and division or properties of operations, at the learner's own pace",
        "Produces all products of two one-digit numbers from memory or an efficient derived-fact strategy, at the learner's own pace",
      ],
    },
    {
      id: "ccss-math.3.OA.D.8",
      title: "Two-step problems with any operation",
      description: "I can solve a story that takes two steps, write its equation with a letter for the unknown, and check that my answer makes sense.",
      subject: "math",
      gradeBand: "3",
      frameworkRefs: [{ framework: "CCSS-Math", code: "3.OA.D.8" }],
      prerequisites: ["ccss-math.3.OA.A.3", "ccss-math.3.NBT.A.1"],
      subDomain: "operations-algebraic-thinking",
      universeRefs: ["u.math.ccss.3-oa-d-8"],
      evidenceStatements: [
        "Solves a two-step story using any mix of the four operations and records it with one or two equations using a letter for the unknown",
        "Checks an answer's reasonableness with a rounding-based estimate or another mental check, and says whether the answer fits",
      ],
    },
    {
      id: "ccss-math.3.OA.D.9",
      title: "Find and explain number patterns",
      description: "I can spot a pattern in an addition or multiplication table and explain why it happens.",
      subject: "math",
      gradeBand: "3",
      frameworkRefs: [{ framework: "CCSS-Math", code: "3.OA.D.9" }],
      prerequisites: ["ccss-math.3.OA.B.5"],
      subDomain: "operations-algebraic-thinking",
      universeRefs: ["u.math.ccss.3-oa-d-9"],
      evidenceStatements: [
        "Identifies a pattern in an addition or multiplication table, such as every multiple of 4 being even, and continues it",
        "Explains a found pattern using how the operations work, such as an even number being two equal addends",
      ],
    },

    // Number & Operations in Base Ten
    {
      id: "ccss-math.3.NBT.A.1",
      title: "Round to the nearest ten or hundred",
      description: "I can round a number to the closest ten or hundred and show how I decided.",
      subject: "math",
      gradeBand: "3",
      frameworkRefs: [{ framework: "CCSS-Math", code: "3.NBT.A.1" }],
      prerequisites: ["ccss-math.2.NBT.A.4"],
      subDomain: "place-value-base-ten",
      universeRefs: ["u.math.ccss.3-nbt-a-1"],
      evidenceStatements: [
        "Rounds a given whole number to the nearest 10 or nearest 100 and shows the decision on a number line or with the halfway point",
        "Names or selects the two tens (or hundreds) a number sits between before rounding",
      ],
    },
    {
      id: "ccss-math.3.NBT.A.2",
      title: "Add and subtract within 1000 with confidence",
      description: "I can add and subtract three-digit numbers using place-value steps that I can explain.",
      subject: "math",
      gradeBand: "3",
      frameworkRefs: [{ framework: "CCSS-Math", code: "3.NBT.A.2" }],
      prerequisites: ["ccss-math.2.NBT.B.7"],
      subDomain: "place-value-base-ten",
      universeRefs: ["u.math.ccss.3-nbt-a-2"],
      evidenceStatements: [
        "Adds or subtracts any pair of numbers within 1000 using a place-value strategy or algorithm, at the learner's own pace",
        "Explains or shows the regrouping in one worked problem, naming what was composed or decomposed",
      ],
    },
    {
      id: "ccss-math.3.NBT.A.3",
      title: "Multiply by tens",
      description: "I can multiply a one-digit number by 10, 20, and up to 90 by thinking in groups of ten.",
      subject: "math",
      gradeBand: "3",
      frameworkRefs: [{ framework: "CCSS-Math", code: "3.NBT.A.3" }],
      prerequisites: ["ccss-math.2.OA.C.4", "ccss-math.2.NBT.A.1a"],
      subDomain: "place-value-base-ten",
      universeRefs: ["u.math.ccss.3-nbt-a-3"],
      evidenceStatements: [
        "Finds a product such as 4 x 60 by reasoning about tens, such as 4 groups of 6 tens making 24 tens, with or without a model",
        "Shows the same product with base-ten materials or a drawing and matches it to the written multiplication",
      ],
    },

    // Number & Operations — Fractions
    {
      id: "ccss-math.3.NF.A.2a",
      title: "Put a unit fraction on the number line",
      description: "I can cut the space between 0 and 1 into equal parts and mark where one part ends.",
      subject: "math",
      gradeBand: "3",
      frameworkRefs: [{ framework: "CCSS-Math", code: "3.NF.A.2a" }],
      prerequisites: ["ccss-math.2.MD.B.6", "ccss-math.2.G.A.3"],
      subDomain: "fractions-decimals",
      universeRefs: ["u.math.ccss.3-nf-a-2a"],
      evidenceStatements: [
        "Partitions the interval from 0 to 1 on a number line into b equal lengths and marks the end of the first length as 1/b",
        "Explains or shows that each of the b parts has the same length and that 1/b names one of them",
      ],
    },
    {
      id: "ccss-math.3.NF.A.2b",
      title: "Put any fraction on the number line",
      // Also carries the umbrella entry u.math.ccss.3-nf-a-2: placing
      // fractions as numbers on the line is evidenced here.
      description: "I can find where a fraction lives on the number line by stepping off unit fractions from 0.",
      subject: "math",
      gradeBand: "3",
      frameworkRefs: [{ framework: "CCSS-Math", code: "3.NF.A.2b" }],
      prerequisites: ["ccss-math.3.NF.A.2a"],
      subDomain: "fractions-decimals",
      universeRefs: ["u.math.ccss.3-nf-a-2", "u.math.ccss.3-nf-a-2b"],
      evidenceStatements: [
        "Marks a/b on a number line by stepping off a lengths of 1/b starting at 0, including fractions greater than 1",
        "Names or selects the fraction shown by a marked point on a partitioned number line",
      ],
    },
    {
      id: "ccss-math.3.NF.A.3a",
      title: "When two fractions are the same number",
      // Also carries the umbrella entry u.math.ccss.3-nf-a-3: reasoning
      // about size to explain equivalence is evidenced here.
      description: "I can show that two fractions are equal when they cover the same amount or land on the same spot.",
      subject: "math",
      gradeBand: "3",
      frameworkRefs: [{ framework: "CCSS-Math", code: "3.NF.A.3a" }],
      prerequisites: ["ccss-math.3.NF.A.2b"],
      subDomain: "fractions-decimals",
      universeRefs: ["u.math.ccss.3-nf-a-3", "u.math.ccss.3-nf-a-3a"],
      evidenceStatements: [
        "Shows with two number lines or two same-size models that a pair of fractions sits at the same point or covers the same amount",
        "Sorts fraction pairs into equivalent and not equivalent, using size reasoning rather than a rule",
      ],
    },
    {
      id: "ccss-math.3.NF.A.3b",
      title: "Make equivalent fractions",
      description: "I can build a fraction that equals a given one and prove it with a picture or a number line.",
      subject: "math",
      gradeBand: "3",
      frameworkRefs: [{ framework: "CCSS-Math", code: "3.NF.A.3b" }],
      prerequisites: ["ccss-math.3.NF.A.3a"],
      subDomain: "fractions-decimals",
      universeRefs: ["u.math.ccss.3-nf-a-3b"],
      evidenceStatements: [
        "Generates a simple equivalent for a given fraction, such as a fraction equal to 1/2 or to 4/6, using a model",
        "Explains or shows why the pair is equivalent by matching the covered amounts or the points on a line",
      ],
    },
    {
      id: "ccss-math.3.NF.A.3c",
      title: "Whole numbers in fraction clothes",
      description: "I can write a whole number as a fraction and recognize a fraction that is really a whole number.",
      subject: "math",
      gradeBand: "3",
      frameworkRefs: [{ framework: "CCSS-Math", code: "3.NF.A.3c" }],
      prerequisites: ["ccss-math.3.NF.A.2b"],
      subDomain: "fractions-decimals",
      universeRefs: ["u.math.ccss.3-nf-a-3c"],
      evidenceStatements: [
        "Writes or builds a whole number as a fraction over 1 and locates both forms at the same point on a number line",
        "Identifies which fractions in a set equal whole numbers, such as 6/2, and names the whole number",
      ],
    },
    {
      id: "ccss-math.3.NF.A.3d",
      title: "Compare fractions that share a part",
      description: "I can compare two fractions when their tops match or their bottoms match, as long as the wholes are the same.",
      subject: "math",
      gradeBand: "3",
      frameworkRefs: [{ framework: "CCSS-Math", code: "3.NF.A.3d" }],
      prerequisites: ["ccss-math.3.NF.A.3a"],
      subDomain: "fractions-decimals",
      universeRefs: ["u.math.ccss.3-nf-a-3d"],
      evidenceStatements: [
        "Compares two fractions with the same denominator by reasoning about how many parts, and records the result with >, =, or <",
        "Compares two fractions with the same numerator by reasoning about the size of the parts, with a model when helpful",
        "Rejects or corrects a comparison made between fractions of different-sized wholes, explaining why it is not fair",
      ],
    },

    // Measurement & Data
    {
      id: "ccss-math.3.MD.A.1",
      title: "Time to the minute and elapsed time",
      description: "I can read clocks to the exact minute and work out how many minutes an activity takes.",
      subject: "math",
      gradeBand: "3",
      frameworkRefs: [{ framework: "CCSS-Math", code: "3.MD.A.1" }],
      prerequisites: ["ccss-math.2.MD.C.7"],
      subDomain: "measurement-data",
      universeRefs: ["u.math.ccss.3-md-a-1"],
      evidenceStatements: [
        "Reads and writes a time to the nearest minute from an analog or digital clock",
        "Solves a story about minutes passing, such as when an activity ends, using a number line diagram or clock model",
      ],
    },
    {
      id: "ccss-math.3.MD.A.2",
      title: "Grams, kilograms, and liters",
      description: "I can weigh and pour to measure mass and liquid amounts, and solve problems about them.",
      subject: "math",
      gradeBand: "3",
      frameworkRefs: [{ framework: "CCSS-Math", code: "3.MD.A.2" }],
      prerequisites: ["ccss-math.2.MD.A.2", "ccss-math.2.OA.A.1"],
      subDomain: "measurement-data",
      universeRefs: ["u.math.ccss.3-md-a-2"],
      evidenceStatements: [
        "Measures or estimates the mass of an object in grams or kilograms, or a liquid volume in liters, choosing a sensible unit",
        "Solves a one-step story about masses or volumes given in the same unit, using any of the four operations with a drawing to show the quantities",
      ],
    },
    {
      id: "ccss-math.3.MD.B.3",
      title: "Graphs where one symbol stands for many",
      description: "I can make a graph whose steps or symbols count more than one, and answer harder questions from it.",
      subject: "math",
      gradeBand: "3",
      frameworkRefs: [{ framework: "CCSS-Math", code: "3.MD.B.3" }],
      prerequisites: ["ccss-math.2.MD.D.10", "ccss-math.3.OA.A.3"],
      subDomain: "measurement-data",
      universeRefs: ["u.math.ccss.3-md-b-3"],
      evidenceStatements: [
        "Builds a picture graph or bar graph with a scale greater than one, such as each symbol standing for 5, for a several-category data set",
        "Answers one- and two-step how-many-more and how-many-fewer questions using the graph's scale",
      ],
    },
    {
      id: "ccss-math.3.MD.B.4",
      title: "Measure to the half and quarter inch",
      description: "I can use a ruler's smaller marks to measure lengths and plot the data I gather.",
      subject: "math",
      gradeBand: "3",
      frameworkRefs: [{ framework: "CCSS-Math", code: "3.MD.B.4" }],
      prerequisites: ["ccss-math.2.MD.D.9", "ccss-math.3.NF.A.2a"],
      subDomain: "measurement-data",
      universeRefs: ["u.math.ccss.3-md-b-4"],
      evidenceStatements: [
        "Measures objects to the nearest half or quarter inch using the ruler's fraction marks",
        "Shows the measurements on a line plot whose scale is marked in halves or quarters",
      ],
    },
    {
      // One lesson honestly teaches the umbrella and both lettered parts
      // together: area as an attribute (5), the unit square (5a), and
      // n squares = n square units (5b).
      id: "ccss-math.3.MD.C.5",
      title: "What area means",
      description: "I can tell how much flat space a shape takes up by covering it with same-size squares.",
      subject: "math",
      gradeBand: "3",
      frameworkRefs: [{ framework: "CCSS-Math", code: "3.MD.C.5" }],
      prerequisites: ["ccss-math.2.G.A.2"],
      subDomain: "measurement-data",
      universeRefs: ["u.math.ccss.3-md-c-5", "u.math.ccss.3-md-c-5a", "u.math.ccss.3-md-c-5b"],
      evidenceStatements: [
        "Points to or states that area is the amount of flat space inside a figure, not its border length",
        "Uses a square with side length 1 unit as the measuring unit and covers a figure with copies of it, no gaps or overlaps",
        "States or selects that a figure covered by n unit squares has an area of n square units",
      ],
    },
    {
      id: "ccss-math.3.MD.C.6",
      title: "Count squares to find area",
      description: "I can find a shape's area by counting the unit squares that cover it, naming the right square unit.",
      subject: "math",
      gradeBand: "3",
      frameworkRefs: [{ framework: "CCSS-Math", code: "3.MD.C.6" }],
      prerequisites: ["ccss-math.3.MD.C.5"],
      subDomain: "measurement-data",
      universeRefs: ["u.math.ccss.3-md-c-6"],
      evidenceStatements: [
        "Counts unit squares to measure the area of a drawn figure and reports it in square centimeters, square meters, square inches, square feet, or improvised square units",
        "Keeps track while counting a larger figure, such as marking counted squares or counting row by row",
      ],
    },
    {
      // Lettered part of 3.MD.C.7: the tiling-equals-multiplying argument
      // is its own lesson; the attested parent skill states the formula.
      id: "ccss-math.3.MD.C.7a",
      title: "Why tiling matches multiplying",
      description: "I can cover a rectangle with squares and show that counting them gives the same answer as multiplying the sides.",
      subject: "math",
      gradeBand: "3",
      frameworkRefs: [{ framework: "CCSS-Math", code: "3.MD.C.7a" }],
      prerequisites: ["ccss-math.3.MD.C.6", "ccss-math.2.OA.C.4"],
      subDomain: "measurement-data",
      universeRefs: ["u.math.ccss.3-md-c-7a"],
      evidenceStatements: [
        "Tiles a rectangle with whole-number side lengths, counts the unit squares, and compares the count to the product of the side lengths",
        "Explains or shows that the rows make equal groups, so multiplying rows by columns counts every square once",
      ],
    },
    {
      id: "ccss-math.3.MD.C.7c",
      title: "Split a side, split the area",
      description: "I can break one side of a rectangle into two pieces and show the whole area is the two smaller areas added together.",
      subject: "math",
      gradeBand: "3",
      frameworkRefs: [{ framework: "CCSS-Math", code: "3.MD.C.7c" }],
      prerequisites: ["ccss-math.3.MD.C.7a", "ccss-math.3.OA.B.5"],
      subDomain: "measurement-data",
      universeRefs: ["u.math.ccss.3-md-c-7c"],
      evidenceStatements: [
        "Draws or tiles a rectangle with one side split as b + c and shows its area equals a x b plus a x c",
        "Uses an area model to find a harder product by splitting it into two easier ones",
      ],
    },
    {
      id: "ccss-math.3.MD.C.7d",
      title: "Area of L-shaped figures",
      description: "I can cut an odd straight-sided figure into rectangles and add their areas to get the total.",
      subject: "math",
      gradeBand: "3",
      frameworkRefs: [{ framework: "CCSS-Math", code: "3.MD.C.7d" }],
      prerequisites: ["ccss-math.3.MD.C.7a"],
      subDomain: "measurement-data",
      universeRefs: ["u.math.ccss.3-md-c-7d"],
      evidenceStatements: [
        "Decomposes a rectilinear figure into non-overlapping rectangles, finds each area, and adds them for the total",
        "Solves a real-world rectilinear area problem, such as floor space of an L-shaped room, showing the decomposition",
      ],
    },
    {
      id: "ccss-math.3.MD.D.8",
      title: "Perimeter of polygons",
      description: "I can find the distance around a shape, fill in a missing side, and show that same-perimeter shapes can hold different areas.",
      subject: "math",
      gradeBand: "3",
      frameworkRefs: [{ framework: "CCSS-Math", code: "3.MD.D.8" }],
      prerequisites: ["ccss-math.2.MD.B.5", "ccss-math.3.MD.C.6"],
      subDomain: "measurement-data",
      universeRefs: ["u.math.ccss.3-md-d-8"],
      evidenceStatements: [
        "Finds a polygon's perimeter from given side lengths, and finds an unknown side when the perimeter is given",
        "Builds or draws two rectangles with the same perimeter but different areas, or the same area but different perimeters, and states the difference",
      ],
    },

    // Geometry
    {
      id: "ccss-math.3.G.A.1",
      title: "Shape families",
      description: "I can group shapes into families by their shared features and draw a four-sided shape that fits no common family.",
      subject: "math",
      gradeBand: "3",
      frameworkRefs: [{ framework: "CCSS-Math", code: "3.G.A.1" }],
      // In-graph prerequisite is grade-1 defining attributes; the grade-2
      // attribute skill (ccss-math.2.G.A.1) lives in the attested
      // ccss-math-1-8 graph, noted in the SME sheet.
      prerequisites: ["ccss-math.1.G.A.1"],
      subDomain: "geometry-k5",
      universeRefs: ["u.math.ccss.3-g-a-1"],
      evidenceStatements: [
        "Sorts rhombuses, rectangles, and squares into the larger quadrilateral category and tells or shows what they share",
        "Draws a quadrilateral that is not a rhombus, rectangle, or square, and explains or shows why it belongs to none of those groups",
      ],
    },
    {
      id: "ccss-math.3.G.A.2",
      title: "Equal-area parts named as fractions",
      description: "I can divide a shape into parts with matching areas and call each part a unit fraction of the whole.",
      subject: "math",
      gradeBand: "3",
      frameworkRefs: [{ framework: "CCSS-Math", code: "3.G.A.2" }],
      prerequisites: ["ccss-math.2.G.A.3", "ccss-math.3.MD.C.5"],
      subDomain: "geometry-k5",
      universeRefs: ["u.math.ccss.3-g-a-2"],
      evidenceStatements: [
        "Partitions a shape into parts with equal areas, such as four parts of a circle or six parts of a rectangle",
        "Names the area of one part as a unit fraction of the whole, such as each of six parts being 1/6 of the shape's area",
      ],
    },
  ],
};
