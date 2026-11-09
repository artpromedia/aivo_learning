/**
 * task-support@v1 word-problem items (NOVA-WP@v1), ENGINEERING-AUTHORED.
 *
 * Status `in_review`: development content until the existing domain-item
 * review/approve flow qualifies them (POST /api/learning/domain-items/:id/
 * approve with a named reviewer). Until then the runtime records responses
 * as practice without scored claims. Nothing here is an educator sign-off.
 *
 * Coverage intent (structures × unknown positions × traps):
 *   add_compare / smaller unknown, "more" keyword trap      (wp-001)
 *   multi_step  3 × 4 − 5, "add the numbers" trap            (wp-002)
 *   add_change  missing start quantity → not enough info     (wp-003)
 *   measurement m → cm conversion, unit check                (wp-004)
 *   equal_groups / group-size unknown                        (wp-005)
 *   mult_compare "times as much", additive trap              (wp-006)
 *   add_change  start unknown, "more" trap                   (wp-007)
 *   add_combine with an irrelevant fact                      (wp-008)
 *   add_change  with an explanation whose agreement is a
 *               COMPANION target (math evidence unaffected)  (wp-009)
 * Unsupported structures stay explicit: UNSUPPORTED_WORD_PROBLEM_STRUCTURES.
 */
import type { TaskSupportItemDraft } from "@aivo/lesson-shell";

const ENGINEERING_AUTHOR = "engineering:task-support";
const VERSION = "task-support@v1" as const;

const lang = { instruction: "en", target: null, response: "en" } as const;
const allStages = ["understand", "facts", "represent", "strategy", "solve", "check"] as const;

function readAloud(text: string) {
  return {
    descriptor: { id: "sp-read", category: "read_aloud" as const, label: "Read it to me" },
    server: { id: "sp-read", category: "read_aloud" as const, assistanceKind: "accommodation" as const, affects: "all" as const, content: text },
  };
}
const askSupport = {
  descriptor: { id: "sp-ask", category: "what_is_it_asking" as const, label: "What is it asking?" },
  server: {
    id: "sp-ask",
    category: "what_is_it_asking" as const,
    assistanceKind: "strategy_prompt" as const,
    affects: ["question"] as const,
    content: "Find the sentence that ends with a question mark. What does it want us to find out?",
  },
};
function firstStep(content: string, affects: Array<"relationship" | "strategy" | "quantities"> = ["relationship", "strategy"]) {
  return {
    descriptor: { id: "sp-first", category: "first_step" as const, label: "Show me how to start" },
    server: { id: "sp-first", category: "first_step" as const, assistanceKind: "partial_model" as const, affects, content },
  };
}
function worked(content: string) {
  return {
    descriptor: { id: "sp-worked", category: "worked_solution" as const, label: "Solve it with me" },
    server: { id: "sp-worked", category: "worked_solution" as const, assistanceKind: "answer_reveal" as const, affects: "all" as const, content },
  };
}

type Support = { descriptor: Record<string, unknown>; server: Record<string, unknown> };
function supports(list: Support[]) {
  return { descriptors: list.map((s) => s.descriptor), server: list.map((s) => s.server) };
}

function item(input: {
  key: string;
  construct: string;
  gradeBand: string;
  segments: Array<[string, string]>;
  payload: Record<string, unknown>;
  answerKey: Record<string, unknown>;
  support: Support[];
  presentations?: Array<{ id: string; kind: string; text: string }>;
  languageDemands: string[];
  /** CCSS objective codes this item teaches (binding requires a match). */
  alignment: string[];
}): TaskSupportItemDraft {
  const text = input.segments.map(([, t]) => t).join(" ");
  const s = supports(input.support);
  return {
    itemKey: input.key,
    version: 1,
    schema: "NOVA-WP@v1",
    construct: input.construct,
    scoringMode: "auto",
    status: "in_review",
    reviewedBy: null,
    payload: {
      contractVersion: VERSION,
      subjects: ["math"],
      family: "word_problem",
      demand: "independent_generation",
      gradeBand: input.gradeBand,
      language: lang,
      languageDemands: input.languageDemands,
      supports: s.descriptors,
      responseMethods: ["choice", "tokens", "text", "aac"],
      readAloud: "permitted",
      ageNeutral: true,
      problem: { text, segments: input.segments.map(([id, t]) => ({ id, text: t })) },
      presentations: [{ id: "original", kind: "original", text }, ...(input.presentations ?? [])],
      stages: [...allStages],
      representations: ["equation", "bar_model", "objects"],
      ...input.payload,
    },
    answerKey: { contractVersion: VERSION, family: "word_problem", supports: s.server, alignment: input.alignment, ...input.answerKey },
  };
}

export const WORD_PROBLEM_ITEMS: TaskSupportItemDraft[] = [
  item({
    key: "nova.wp.compare-smaller.k2-001",
    alignment: ["1.OA.A.1", "2.OA.A.1"],
    construct: "math.word_problem.add_compare.smaller_unknown",
    gradeBand: "K-2",
    languageDemands: ["comparative", "quantity", "reference"],
    segments: [
      ["s1", "Mina has 12 cards."],
      ["s2", "Mina has 5 more cards than Jo."],
      ["s3", "How many cards does Jo have?"],
    ],
    presentations: [
      { id: "plain", kind: "plain_language", text: "Mina has 12 cards. Jo has some cards. Mina has 5 more cards than Jo. How many cards does Jo have?" },
    ],
    payload: {
      questionChoices: [
        { id: "q1", text: "How many cards Jo has" },
        { id: "q2", text: "How many cards Mina has" },
        { id: "q3", text: "How many cards they have together" },
      ],
      strategyChoices: [
        { id: "st1", text: "Take the extra 5 away from Mina's 12" },
        { id: "st2", text: "Add 12 and 5" },
        { id: "st3", text: "Count up from 5 to 12" },
      ],
      checkChoices: [
        { id: "c1", text: "Jo has 7 cards, which is fewer than Mina's 12" },
        { id: "c2", text: "Jo has 17 cards" },
        { id: "c3", text: "Mina has 7 cards" },
      ],
      units: ["cards"],
      allowNotEnoughInfo: true,
    },
    support: [
      readAloud("Mina has 12 cards. Mina has 5 more cards than Jo. How many cards does Jo have?"),
      askSupport,
      {
        descriptor: { id: "sp-plain", category: "plain_language", label: "Say it another way" },
        server: { id: "sp-plain", category: "plain_language", assistanceKind: "accommodation", affects: "all", content: "Mina has 12 cards. Jo has some cards. Mina has 5 more cards than Jo. How many cards does Jo have?", presentationId: "plain" },
      },
      {
        descriptor: { id: "sp-vocab", category: "vocabulary", label: "What does “more than” mean here?" },
        server: { id: "sp-vocab", category: "vocabulary", assistanceKind: "linguistic_cue", affects: ["relationship"], content: "“Mina has 5 more than Jo” means Mina's pile is the bigger one. Jo's pile is 5 smaller." },
      },
      firstStep("Draw two bars: a long one for Mina's 12 cards and a shorter one for Jo. The gap between them is 5."),
      worked("Mina has 5 more than Jo, so Jo has 5 fewer than 12. 12 − 5 = 7. Jo has 7 cards."),
    ],
    answerKey: {
      structure: "add_compare",
      unknown: "smaller",
      roles: {},
      question: { choiceIds: ["q1"], segmentIds: ["s3"] },
      quantities: [
        { segmentId: "s1", value: 12, unit: "cards" },
        { segmentId: "s2", value: 5, unit: "cards" },
      ],
      irrelevantSegmentIds: [],
      unresolved: null,
      relationship: { acceptedForms: [["12 - 5 = ?"], ["? + 5 = 12"], ["5 + ? = 12"], ["12 - ? = 5"]] },
      bar: { kind: "compare", larger: 12, smaller: null, difference: 5 },
      misconceptions: [{ form: ["12 + 5 = ?"], code: "relationship.keyword_more_means_add" }],
      strategy: { acceptedChoiceIds: ["st1", "st3"] },
      answer: { value: 7, unit: "cards", tolerance: 0 },
      check: { acceptedChoiceIds: ["c1"] },
      feedback: {
        "relationship.keyword_more_means_add": "“More” doesn't always mean add. Who has more here? Mina does, so Jo has fewer.",
      },
      workedSolution: "Mina has 5 more than Jo, so Jo has 5 fewer than 12. 12 − 5 = 7. Jo has 7 cards.",
      presentationReview: { plain: { meaningPreserved: true, reviewedBy: null } },
      examples: [
        {
          label: "full workspace, valid compare model",
          response: { method: "choice", understand: { choiceId: "q1" }, facts: { quantities: [{ segmentId: "s1", value: 12, unit: "cards" }, { segmentId: "s2", value: 5, unit: "cards" }] }, represent: { kind: "equation", equations: ["12 - 5 = ?"] }, strategy: { choiceId: "st1" }, solve: { value: 7, unit: "cards" }, check: { choiceId: "c1" } },
          expect: { question: "demonstrated", quantities: "demonstrated", relationship: "demonstrated", strategy: "demonstrated", calculation: "demonstrated", interpretation: "demonstrated" },
        },
        {
          label: "valid alternative: missing-addend form",
          response: { method: "text", represent: { kind: "equation", equations: ["5 + ? = 12"] }, solve: { value: 7 } },
          expect: { relationship: "demonstrated", calculation: "demonstrated", question: "not_assessed" },
        },
        {
          label: "valid alternative: compare bar model",
          response: { method: "tokens", represent: { kind: "bar_model", bar: { kind: "compare", larger: 12, smaller: null, difference: 5 } }, solve: { value: 7 } },
          expect: { relationship: "demonstrated", calculation: "demonstrated" },
        },
        {
          label: "keyword trap: more → add",
          response: { method: "text", represent: { kind: "equation", equations: ["12 + 5 = 17"] }, solve: { value: 17 } },
          expect: { relationship: "not_demonstrated", calculation: "not_demonstrated" },
        },
        {
          label: "right number, invalid relationship",
          response: { method: "text", represent: { kind: "equation", equations: ["5 + 2 = 7"] }, solve: { value: 7 } },
          expect: { relationship: "not_demonstrated", calculation: "demonstrated" },
        },
      ],
    },
  }),

  item({
    key: "nova.wp.multistep-groups.3-5-002",
    alignment: ["3.OA.D.8"],
    construct: "math.word_problem.multi_step.equal_groups_then_take_away",
    gradeBand: "3-5",
    languageDemands: ["quantity", "multi_step", "temporal"],
    segments: [
      ["s1", "Ana has 3 bags."],
      ["s2", "Each bag has 4 marbles."],
      ["s3", "She gives away 5 marbles."],
      ["s4", "How many marbles does Ana have now?"],
    ],
    payload: {
      questionChoices: [
        { id: "q1", text: "How many marbles Ana has left" },
        { id: "q2", text: "How many marbles Ana gave away" },
        { id: "q3", text: "How many bags Ana has" },
      ],
      strategyChoices: [
        { id: "st1", text: "Find all the marbles in the bags, then take away the ones she gives" },
        { id: "st2", text: "Add all the numbers" },
        { id: "st3", text: "Take 5 away from 4" },
      ],
      checkChoices: [
        { id: "c1", text: "Ana has 7 marbles left" },
        { id: "c2", text: "Ana gave away 7 marbles" },
      ],
      units: ["marbles"],
      allowNotEnoughInfo: true,
    },
    support: [
      readAloud("Ana has 3 bags. Each bag has 4 marbles. She gives away 5 marbles. How many marbles does Ana have now?"),
      askSupport,
      firstStep("First find how many marbles are in all the bags together."),
      worked("3 bags with 4 marbles each is 3 × 4 = 12 marbles. She gives away 5, so 12 − 5 = 7. Ana has 7 marbles."),
    ],
    answerKey: {
      structure: "multi_step",
      unknown: "result",
      roles: {},
      question: { choiceIds: ["q1"], segmentIds: ["s4"] },
      quantities: [
        { segmentId: "s1", value: 3, unit: "bags" },
        { segmentId: "s2", value: 4, unit: "marbles" },
        { segmentId: "s3", value: 5, unit: "marbles" },
      ],
      irrelevantSegmentIds: [],
      unresolved: null,
      relationship: { acceptedForms: [["3 x 4 = 12", "12 - 5 = ?"], ["3 x 4 - 5 = ?"], ["4 + 4 + 4 = 12", "12 - 5 = ?"]] },
      misconceptions: [
        { form: ["3 + 4 = ?"], code: "relationship.added_groups" },
        { form: ["3 x 4 + 5 = ?"], code: "relationship.gave_away_means_add" },
      ],
      strategy: { acceptedChoiceIds: ["st1"] },
      answer: { value: 7, unit: "marbles", tolerance: 0 },
      check: { acceptedChoiceIds: ["c1"] },
      feedback: {
        "relationship.added_groups": "Each bag has 4 marbles. How many marbles are in 3 bags like that?",
        "relationship.gave_away_means_add": "She gives marbles away. Does she end up with more or fewer?",
      },
      workedSolution: "3 bags with 4 marbles each is 3 × 4 = 12 marbles. She gives away 5, so 12 − 5 = 7. Ana has 7 marbles.",
      examples: [
        {
          label: "two-step model",
          response: { method: "text", represent: { kind: "equation", equations: ["3 x 4 = 12", "12 - 5 = 7"] }, solve: { value: 7, unit: "marbles" } },
          expect: { relationship: "demonstrated", calculation: "demonstrated" },
        },
        {
          label: "one combined expression (valid alternative)",
          response: { method: "text", represent: { kind: "equation", equations: ["4 × 3 − 5 = ?"] }, solve: { value: 7 } },
          expect: { relationship: "demonstrated", calculation: "demonstrated" },
        },
        {
          label: "same final number by adding the numbers",
          response: { method: "text", represent: { kind: "equation", equations: ["3 + 4 = 7"] }, solve: { value: 7 } },
          expect: { relationship: "not_demonstrated", calculation: "demonstrated" },
        },
      ],
    },
  }),

  item({
    key: "nova.wp.missing-start.k2-003",
    alignment: ["1.OA.A.1", "2.OA.A.1"],
    construct: "math.word_problem.add_change.not_enough_information",
    gradeBand: "K-2",
    languageDemands: ["quantity", "reference"],
    segments: [
      ["s1", "Leo has some stickers."],
      ["s2", "He buys 6 more stickers at the store,"],
      ["s3", "which is 2 blocks away."],
      ["s4", "How many stickers does Leo have now?"],
    ],
    payload: {
      checkChoices: [
        { id: "c1", text: "We need to know how many stickers Leo had at the start" },
        { id: "c2", text: "Leo has 8 stickers" },
      ],
      units: ["stickers"],
      allowNotEnoughInfo: true,
    },
    support: [
      readAloud("Leo has some stickers. He buys 6 more stickers at the store, which is 2 blocks away. How many stickers does Leo have now?"),
      askSupport,
      worked("We know Leo buys 6 more stickers, but the problem never says how many he had at the start. There is not enough information to find a number."),
    ],
    answerKey: {
      structure: "add_change",
      unknown: "result",
      roles: {},
      question: { choiceIds: [], segmentIds: ["s4"] },
      quantities: [{ segmentId: "s2", value: 6, unit: "stickers" }],
      irrelevantSegmentIds: ["s3"],
      unresolved: "missing_quantity",
      relationship: { acceptedForms: [] },
      misconceptions: [],
      answer: { notEnoughInfo: true },
      check: { acceptedChoiceIds: ["c1"] },
      feedback: { "solve.missing_quantity": "How many stickers did Leo have at the start? Does the problem tell us?" },
      workedSolution: "We know Leo buys 6 more stickers, but the problem never says how many he had at the start. There is not enough information to find a number.",
      examples: [
        { label: "names what is missing", response: { method: "choice", solve: { notEnoughInfo: true }, check: { choiceId: "c1" } }, expect: { interpretation: "demonstrated", calculation: "not_assessed" } },
        { label: "invents a starting amount", response: { method: "text", solve: { value: 8 } }, expect: { calculation: "not_demonstrated", interpretation: "not_demonstrated" } },
        { label: "uses the distance as a quantity", response: { method: "text", facts: { quantities: [{ segmentId: "s2", value: 6 }, { segmentId: "s3", value: 2 }] }, solve: { value: 8 } }, expect: { quantities: "not_demonstrated" } },
      ],
    },
  }),

  item({
    key: "nova.wp.measure-convert.3-5-004",
    alignment: ["4.MD.A.2"],
    construct: "math.word_problem.measurement.convert_then_subtract",
    gradeBand: "3-5",
    languageDemands: ["quantity", "multi_step"],
    segments: [
      ["s1", "A ribbon is 2 meters long."],
      ["s2", "Sam cuts off 50 centimeters."],
      ["s3", "How many centimeters long is the ribbon now?"],
    ],
    payload: {
      units: ["centimeters", "meters"],
      allowNotEnoughInfo: true,
      strategyChoices: [
        { id: "st1", text: "Change meters to centimeters first, then subtract" },
        { id: "st2", text: "Subtract 50 from 2" },
      ],
    },
    support: [
      readAloud("A ribbon is 2 meters long. Sam cuts off 50 centimeters. How many centimeters long is the ribbon now?"),
      askSupport,
      firstStep("1 meter is 100 centimeters. How many centimeters is 2 meters?", ["relationship", "quantities"]),
      worked("2 meters is 200 centimeters. 200 − 50 = 150. The ribbon is 150 centimeters long."),
    ],
    answerKey: {
      structure: "measurement",
      unknown: "result",
      roles: {},
      question: { choiceIds: [], segmentIds: ["s3"] },
      quantities: [
        { segmentId: "s1", value: 2, unit: "meters" },
        { segmentId: "s2", value: 50, unit: "centimeters" },
      ],
      irrelevantSegmentIds: [],
      unresolved: null,
      relationship: { acceptedForms: [["2 x 100 = 200", "200 - 50 = ?"], ["200 - 50 = ?"], ["2 x 100 - 50 = ?"]] },
      misconceptions: [
        { form: ["50 - 2 = ?"], code: "relationship.mixed_units" },
        { form: ["2 - 50 = ?"], code: "relationship.mixed_units" },
      ],
      strategy: { acceptedChoiceIds: ["st1"] },
      answer: { value: 150, unit: "centimeters", tolerance: 0 },
      feedback: { "relationship.mixed_units": "The lengths use different units. Change meters to centimeters first." },
      workedSolution: "2 meters is 200 centimeters. 200 − 50 = 150. The ribbon is 150 centimeters long.",
      examples: [
        { label: "convert then subtract", response: { method: "text", represent: { kind: "equation", equations: ["2 x 100 = 200", "200 - 50 = 150"] }, solve: { value: 150, unit: "centimeters" } }, expect: { relationship: "demonstrated", calculation: "demonstrated", interpretation: "not_assessed" } },
        { label: "right number, wrong unit", response: { method: "text", solve: { value: 150, unit: "meters" } }, expect: { calculation: "demonstrated", interpretation: "not_demonstrated" } },
        { label: "mixed units", response: { method: "text", represent: { kind: "equation", equations: ["50 - 2 = 48"] }, solve: { value: 48 } }, expect: { relationship: "not_demonstrated", calculation: "not_demonstrated" } },
      ],
    },
  }),

  item({
    key: "nova.wp.equal-groups-size.3-5-005",
    alignment: ["3.OA.A.3"],
    construct: "math.word_problem.equal_groups.group_size_unknown",
    gradeBand: "3-5",
    languageDemands: ["quantity"],
    segments: [
      ["s1", "There are 24 chairs."],
      ["s2", "They are put in 4 equal rows."],
      ["s3", "How many chairs are in each row?"],
    ],
    payload: { units: ["chairs"], allowNotEnoughInfo: true },
    support: [
      readAloud("There are 24 chairs. They are put in 4 equal rows. How many chairs are in each row?"),
      askSupport,
      firstStep("Share the 24 chairs out one at a time into 4 rows."),
      worked("24 chairs shared into 4 equal rows: 24 ÷ 4 = 6. There are 6 chairs in each row."),
    ],
    answerKey: {
      structure: "equal_groups",
      unknown: "group_size",
      roles: {},
      question: { choiceIds: [], segmentIds: ["s3"] },
      quantities: [
        { segmentId: "s1", value: 24, unit: "chairs" },
        { segmentId: "s2", value: 4, unit: "rows" },
      ],
      irrelevantSegmentIds: [],
      unresolved: null,
      relationship: { acceptedForms: [["24 / 4 = ?"], ["4 x ? = 24"], ["? x 4 = 24"]] },
      bar: { kind: "equal_groups", groups: 4, perGroup: null, total: 24 },
      misconceptions: [{ form: ["24 x 4 = ?"], code: "relationship.multiplied_total" }],
      answer: { value: 6, unit: "chairs", tolerance: 0 },
      feedback: { "relationship.multiplied_total": "We already know the total, 24. We need how many go in each row." },
      workedSolution: "24 chairs shared into 4 equal rows: 24 ÷ 4 = 6. There are 6 chairs in each row.",
      examples: [
        { label: "missing factor", response: { method: "text", represent: { kind: "equation", equations: ["4 x ? = 24"] }, solve: { value: 6 } }, expect: { relationship: "demonstrated", calculation: "demonstrated" } },
        { label: "equal-groups model", response: { method: "tokens", represent: { kind: "bar_model", bar: { kind: "equal_groups", groups: 4, perGroup: null, total: 24 } }, solve: { value: 6 } }, expect: { relationship: "demonstrated" } },
        { label: "multiplies the total", response: { method: "text", represent: { kind: "equation", equations: ["24 x 4 = 96"] }, solve: { value: 96 } }, expect: { relationship: "not_demonstrated", calculation: "not_demonstrated" } },
      ],
    },
  }),

  item({
    key: "nova.wp.times-as-much.3-5-006",
    alignment: ["4.OA.A.2"],
    construct: "math.word_problem.mult_compare.product_unknown",
    gradeBand: "3-5",
    languageDemands: ["comparative", "quantity"],
    segments: [
      ["s1", "A puppy weighs 3 kilograms."],
      ["s2", "Its mother weighs 6 times as much as the puppy."],
      ["s3", "How many kilograms does the mother weigh?"],
    ],
    payload: { units: ["kilograms"], allowNotEnoughInfo: true },
    support: [
      readAloud("A puppy weighs 3 kilograms. Its mother weighs 6 times as much as the puppy. How many kilograms does the mother weigh?"),
      askSupport,
      {
        descriptor: { id: "sp-vocab", category: "vocabulary", label: "What does “times as much” mean?" },
        server: { id: "sp-vocab", category: "vocabulary", assistanceKind: "linguistic_cue", affects: ["relationship"], content: "“6 times as much” means 6 groups the size of the puppy's weight." },
      },
      worked("6 times as much as 3 kilograms is 6 × 3 = 18. The mother weighs 18 kilograms."),
    ],
    answerKey: {
      structure: "mult_compare",
      unknown: "product",
      roles: {},
      question: { choiceIds: [], segmentIds: ["s3"] },
      quantities: [
        { segmentId: "s1", value: 3, unit: "kilograms" },
        { segmentId: "s2", value: 6, unit: null },
      ],
      irrelevantSegmentIds: [],
      unresolved: null,
      relationship: { acceptedForms: [["3 x 6 = ?"], ["3 + 3 + 3 + 3 + 3 + 3 = ?"]] },
      misconceptions: [{ form: ["3 + 6 = ?"], code: "relationship.times_as_much_added" }],
      answer: { value: 18, unit: "kilograms", tolerance: 0 },
      feedback: { "relationship.times_as_much_added": "“6 times as much” means 6 groups of 3, not 6 more." },
      workedSolution: "6 times as much as 3 kilograms is 6 × 3 = 18. The mother weighs 18 kilograms.",
      examples: [
        { label: "multiplicative compare", response: { method: "text", represent: { kind: "equation", equations: ["6 x 3 = 18"] }, solve: { value: 18 } }, expect: { relationship: "demonstrated", calculation: "demonstrated" } },
        { label: "additive misreading", response: { method: "text", represent: { kind: "equation", equations: ["3 + 6 = 9"] }, solve: { value: 9 } }, expect: { relationship: "not_demonstrated", calculation: "not_demonstrated" } },
      ],
    },
  }),

  item({
    key: "nova.wp.start-unknown.k2-007",
    alignment: ["1.OA.A.1", "2.OA.A.1"],
    construct: "math.word_problem.add_change.start_unknown",
    gradeBand: "K-2",
    languageDemands: ["temporal", "quantity"],
    segments: [
      ["s1", "Some birds were in a tree."],
      ["s2", "4 more birds came."],
      ["s3", "Now there are 9 birds in the tree."],
      ["s4", "How many birds were in the tree at first?"],
    ],
    payload: { units: ["birds"], allowNotEnoughInfo: true },
    support: [
      readAloud("Some birds were in a tree. 4 more birds came. Now there are 9 birds in the tree. How many birds were in the tree at first?"),
      askSupport,
      firstStep("Draw the 9 birds that are there now. Which 4 came later?"),
      worked("9 birds now, and 4 of them came later. 9 − 4 = 5. There were 5 birds at first."),
    ],
    answerKey: {
      structure: "add_change",
      unknown: "start",
      roles: {},
      question: { choiceIds: [], segmentIds: ["s4"] },
      quantities: [
        { segmentId: "s2", value: 4, unit: "birds" },
        { segmentId: "s3", value: 9, unit: "birds" },
      ],
      irrelevantSegmentIds: [],
      unresolved: null,
      relationship: { acceptedForms: [["? + 4 = 9"], ["9 - 4 = ?"], ["4 + ? = 9"]] },
      bar: { kind: "part_whole", whole: 9, parts: [null, 4] },
      misconceptions: [{ form: ["9 + 4 = ?"], code: "relationship.keyword_more_means_add" }],
      answer: { value: 5, unit: "birds", tolerance: 0 },
      feedback: { "relationship.keyword_more_means_add": "The 9 birds already include the 4 that came. Are there more or fewer at the start?" },
      workedSolution: "9 birds now, and 4 of them came later. 9 − 4 = 5. There were 5 birds at first.",
      examples: [
        { label: "start-unknown equation", response: { method: "text", represent: { kind: "equation", equations: ["? + 4 = 9"] }, solve: { value: 5 } }, expect: { relationship: "demonstrated", calculation: "demonstrated" } },
        { label: "keyword trap", response: { method: "text", represent: { kind: "equation", equations: ["9 + 4 = 13"] }, solve: { value: 13 } }, expect: { relationship: "not_demonstrated", calculation: "not_demonstrated" } },
      ],
    },
  }),

  item({
    key: "nova.wp.combine-distractor.k2-008",
    alignment: ["1.OA.A.1", "K.OA.A.2"],
    construct: "math.word_problem.add_combine.irrelevant_information",
    gradeBand: "K-2",
    languageDemands: ["quantity"],
    segments: [
      ["s1", "Kim has 6 red pens and 3 blue pens."],
      ["s2", "She is 7 years old."],
      ["s3", "How many pens does Kim have?"],
    ],
    payload: { units: ["pens"], allowNotEnoughInfo: true },
    support: [
      readAloud("Kim has 6 red pens and 3 blue pens. She is 7 years old. How many pens does Kim have?"),
      askSupport,
      worked("Kim's age does not change how many pens she has. 6 + 3 = 9. Kim has 9 pens."),
    ],
    answerKey: {
      structure: "add_combine",
      unknown: "whole",
      roles: {},
      question: { choiceIds: [], segmentIds: ["s3"] },
      quantities: [
        { segmentId: "s1", value: 6, unit: "pens" },
        { segmentId: "s1", value: 3, unit: "pens" },
      ],
      irrelevantSegmentIds: ["s2"],
      unresolved: null,
      relationship: { acceptedForms: [["6 + 3 = ?"]] },
      bar: { kind: "part_whole", whole: null, parts: [6, 3] },
      misconceptions: [{ form: ["6 + 3 + 7 = ?"], code: "relationship.used_irrelevant" }],
      answer: { value: 9, unit: "pens", tolerance: 0 },
      feedback: { "relationship.used_irrelevant": "Kim's age isn't a number of pens. Which numbers are pens?" },
      workedSolution: "Kim's age does not change how many pens she has. 6 + 3 = 9. Kim has 9 pens.",
      examples: [
        { label: "ignores the age", response: { method: "text", represent: { kind: "equation", equations: ["6 + 3 = 9"] }, solve: { value: 9 } }, expect: { relationship: "demonstrated", calculation: "demonstrated" } },
        { label: "adds the age", response: { method: "text", represent: { kind: "equation", equations: ["6 + 3 + 7 = 16"] }, solve: { value: 16 } }, expect: { relationship: "not_demonstrated", calculation: "not_demonstrated" } },
        { label: "marks the age as irrelevant", response: { method: "tokens", facts: { quantities: [{ segmentId: "s1", value: 6 }, { segmentId: "s1", value: 3 }], irrelevantSegmentIds: ["s2"] }, solve: { value: 9 } }, expect: { quantities: "demonstrated", calculation: "demonstrated" } },
      ],
    },
  }),

  item({
    key: "nova.wp.explain-agreement.k2-009",
    alignment: ["1.OA.A.1"],
    construct: "math.word_problem.add_change.result_unknown_with_explanation",
    gradeBand: "K-2",
    languageDemands: ["quantity", "reference"],
    segments: [
      ["s1", "Mia has 3 cards."],
      ["s2", "Her friend gives her 4 more cards."],
      ["s3", "How many cards does Mia have now?"],
    ],
    payload: { units: ["cards"], allowNotEnoughInfo: true },
    support: [
      readAloud("Mia has 3 cards. Her friend gives her 4 more cards. How many cards does Mia have now?"),
      worked("Mia starts with 3 and gets 4 more. 3 + 4 = 7. Mia has 7 cards."),
    ],
    answerKey: {
      structure: "add_change",
      unknown: "result",
      roles: {},
      question: { choiceIds: [], segmentIds: ["s3"] },
      quantities: [
        { segmentId: "s1", value: 3, unit: "cards" },
        { segmentId: "s2", value: 4, unit: "cards" },
      ],
      irrelevantSegmentIds: [],
      unresolved: null,
      relationship: { acceptedForms: [["3 + 4 = ?"]] },
      misconceptions: [{ form: ["4 - 3 = ?"], code: "relationship.subtracted" }],
      answer: { value: 7, unit: "cards", tolerance: 0 },
      // The explanation's language is a COMPANION target: agreement is
      // practised and recorded beside the math, never instead of it.
      explanation: {
        version: "wp-explain-agreement@1",
        language: "en",
        measures: [
          { dimension: "agreement", role: "companion" },
          { dimension: "meaning", role: "companion" },
        ],
        accepted: ["(she|mia) (has|has_got) (7|seven) cards {any:0-3}", "(she|mia) (now_has|has_now) (7|seven) cards {any:0-3}"],
        errors: [{ pattern: "(she|mia) (have|have_got) (7|seven) cards {any:0-3}", dimension: "agreement", code: "agreement.she_has", preserves: ["meaning"] }],
      },
      feedback: { "agreement.she_has": "Your math is right! Say it with “she has”: “She has seven cards.”" },
      workedSolution: "Mia starts with 3 and gets 4 more. 3 + 4 = 7. Mia has 7 cards.",
      examples: [
        {
          label: "correct model, agreement slip in the explanation",
          response: { method: "text", represent: { kind: "equation", equations: ["3 + 4 = 7"] }, solve: { value: 7 }, check: { explanation: { text: "She have seven cards." } } },
          expect: { relationship: "demonstrated", calculation: "demonstrated", agreement: "not_demonstrated", meaning: "demonstrated" },
        },
        {
          label: "subtracts",
          response: { method: "text", represent: { kind: "equation", equations: ["4 - 3 = 1"] }, solve: { value: 1 } },
          expect: { relationship: "not_demonstrated", calculation: "not_demonstrated" },
        },
      ],
    },
  }),
];

export { ENGINEERING_AUTHOR };
