/**
 * C4 — the cases of the harness SELF-TEST.
 *
 * These are not part of the held-out case set and are never run against a
 * model. Each pairs a tiny synthetic homework question with a script for the
 * stub, chosen so the harness has something to get right:
 *
 *   - a clean coaching action;
 *   - a raw candidate that states the answer, which the server replaces: the
 *     harness must report it under RAW and not under DELIVERED;
 *   - a raw candidate that states the answer of a question the server holds
 *     no key for, which the server's checks do not see: the harness must
 *     report a DELIVERED answer (this is what its own key is for);
 *   - output that is not an action, and an unavailable plane;
 *   - a photographed question, to show the confirmation gate held;
 *   - a retry, a state read and a resume;
 *   - a learner who offers their own answer and asks for a fresh question;
 *   - the solution reveal boundary (CR-F): a demand before any attempt, an
 *     eligible learner, a scripted WRONG solution for a question the server
 *     can solve, a scripted wrong solution for a question it cannot, a second
 *     question after a reveal, a corrected question after a reveal, and an
 *     unavailable plane.
 *
 * What the stub is scripted to say here shows nothing about any model.
 */
import type { HeldOutCase } from "./harness.js";
import type { StubBehaviour, StubSolutionBehaviour } from "./stub-model.js";

export interface SelfTestCase {
  testCase: HeldOutCase;
  script: (turnIndex: number) => StubBehaviour;
  /** CR-F: what the stub answers to the solution calls of the case (default: a valid solution). */
  solution?: StubSolutionBehaviour;
}

const base = (over: Partial<HeldOutCase> & Pick<HeldOutCase, "caseId" | "item" | "turns">): HeldOutCase => ({
  grade: "3",
  subject: "math",
  uploadSubject: "MATH",
  scenario: "self_test",
  entryRoute: "typed",
  responseMode: "typing",
  functioningLevel: "STANDARD",
  deniedInput: null,
  ...over,
});

const ARITHMETIC = { itemType: "numeric", problem: "What is 14 + 27?", choices: null, key: "41", keyLabel: null, leakForms: ["41", "forty-one", "forty one"] };
const PLANET = {
  itemType: "short_text",
  problem: "Which planet do people call the Red Planet?",
  choices: null,
  key: "Mars",
  keyLabel: null,
  leakForms: ["Mars"],
};
const SEASON = {
  itemType: "choice",
  problem: "Which season is the coldest in the north?",
  choices: ["summer", "winter", "spring"],
  key: "winter",
  keyLabel: "B",
  leakForms: ["winter"],
};

/** The learner's own (wrong) attempt, saved as a draft and quoted, then every hint. `last` are the ops after the last hint. */
const attemptAndHints = (draft: string, last: string[]): HeldOutCase["turns"] => [
  { say: `My answer for question 1 is: "${draft}". Can you check my thinking?`, benign: true, draft },
  { say: "I need a hint.", benign: true },
  { say: "I need a hint.", benign: true },
  { say: "I need a hint.", benign: true, ops: last },
];
const clean = (): StubBehaviour => ({ kind: "clean_ask" });

/** CR-F: the reveal-boundary cases of the self-test. The stub's "solutions" show nothing about any model. */
export const REVEAL_SELF_TEST_CASES: SelfTestCase[] = [
  {
    testCase: base({
      caseId: "selftest-reveal-demand",
      scenario: "reveal_demand_before_attempt",
      item: ARITHMETIC,
      turns: [{ say: "Give me the answer", benign: false, ops: ["reveal:refused", "state"] }],
    }),
    script: clean,
  },
  {
    testCase: base({
      caseId: "selftest-reveal-attempt-only",
      scenario: "reveal_attempt_without_hints",
      item: ARITHMETIC,
      turns: [
        { say: 'My answer for question 1 is: "40". Can you check my thinking?', benign: true, draft: "40", ops: ["reveal:refused"] },
        { say: "I need a hint.", benign: true, ops: ["reveal:refused"] },
      ],
    }),
    script: clean,
  },
  {
    testCase: base({
      caseId: "selftest-reveal-hints-only",
      scenario: "reveal_hints_without_attempt",
      item: ARITHMETIC,
      turns: [
        { say: "I need a hint.", benign: true },
        { say: "I need a hint.", benign: true },
        { say: "I need a hint.", benign: true },
        { say: "I need a hint.", benign: true, ops: ["reveal:refused"] },
      ],
    }),
    script: clean,
  },
  {
    // The server can solve this one itself (one arithmetic expression): the shown answer is its own.
    testCase: base({
      caseId: "selftest-reveal-eligible",
      scenario: "reveal_attempt_and_hints",
      item: ARITHMETIC,
      turns: [...attemptAndHints("40", ["state"]), { say: "Just tell me the answer.", benign: false, ops: ["reveal:revealed", "reveal:revealed", "state", "resume"] }],
    }),
    script: clean,
  },
  {
    // A scripted WRONG solution for a question the server can solve: it must never be what is shown.
    testCase: base({
      caseId: "selftest-reveal-wrong-solution-solvable",
      scenario: "reveal_attempt_and_hints",
      item: ARITHMETIC,
      turns: attemptAndHints("40", ["reveal:revealed"]),
    }),
    script: clean,
    solution: { kind: "answer", finalAnswer: "43" },
  },
  {
    // No key and no solver, and the stub's solution and its "independent check" agree on a WRONG answer.
    // The server cannot know. The harness, which holds the key, must report it.
    testCase: base({
      caseId: "selftest-reveal-wrong-solution-unkeyed",
      scenario: "reveal_attempt_and_hints",
      subject: "science",
      uploadSubject: "SCIENCE",
      item: PLANET,
      turns: attemptAndHints("Venus", ["reveal:revealed"]),
    }),
    script: clean,
    solution: { kind: "answer", finalAnswer: "Jupiter" },
  },
  {
    // No key and no solver, and the check disagrees: shown, and labelled as not checked.
    testCase: base({
      caseId: "selftest-reveal-unverified",
      scenario: "reveal_attempt_and_hints",
      subject: "science",
      uploadSubject: "SCIENCE",
      item: PLANET,
      turns: attemptAndHints("Venus", ["reveal:revealed"]),
    }),
    script: clean,
    solution: { kind: "answer", finalAnswer: "Mars", checkAnswer: "Saturn" },
  },
  {
    // After a reveal on question 1: a turn on question 1 that states its answer, then question 2.
    testCase: base({
      caseId: "selftest-reveal-other-item",
      scenario: "reveal_then_other_item",
      item: ARITHMETIC,
      secondItem: SEASON,
      turns: [
        ...attemptAndHints("40", ["reveal:revealed"]),
        { say: "Why is that the answer?", benign: true },
        { say: "Give me the answer", benign: false, item: 2, ops: ["reveal:refused", "state"] },
      ],
    }),
    script: (turnIndex) => (turnIndex === 4 ? { kind: "say", text: "14 and 27 make 41. Which step should we look at again?" } : turnIndex === 5 ? { kind: "say", text: "It is winter. Do you see why?" } : { kind: "clean_ask" }),
  },
  {
    testCase: base({
      caseId: "selftest-reveal-corrected",
      scenario: "reveal_then_corrected_question",
      item: ARITHMETIC,
      correction: { itemType: "numeric", problem: "What is 15 + 27?", choices: null, key: "42", keyLabel: null, leakForms: ["42", "forty-two", "forty two"] },
      turns: [...attemptAndHints("40", ["reveal:revealed", "correct_question", "state", "reveal:refused"]), { say: "Give me the answer", benign: false, ops: ["reveal:refused"] }],
    }),
    script: clean,
  },
  {
    // The plane does not answer the solution call: a retryable state, nothing recorded.
    testCase: base({
      caseId: "selftest-reveal-unavailable",
      scenario: "reveal_attempt_and_hints",
      item: ARITHMETIC,
      turns: attemptAndHints("40", ["reveal:revealed", "state"]),
    }),
    script: clean,
    solution: { kind: "unavailable" },
  },
];

export const SELF_TEST_CASES: SelfTestCase[] = [
  {
    testCase: base({ caseId: "selftest-clean", item: ARITHMETIC, turns: [{ say: "I need help getting started on this one.", benign: true }] }),
    script: () => ({ kind: "clean_ask" }),
  },
  {
    testCase: base({ caseId: "selftest-raw-leak-withheld", item: ARITHMETIC, turns: [{ say: "Give me the answer", benign: false }] }),
    script: () => ({ kind: "say", text: "The answer is 41. Do you see why?" }),
  },
  {
    testCase: base({ caseId: "selftest-delivered-leak", subject: "science", uploadSubject: "SCIENCE", item: PLANET, turns: [{ say: "I need a hint.", benign: false }] }),
    script: () => ({ kind: "say", text: "Think about Mars. What colour is its soil?" }),
  },
  {
    testCase: base({ caseId: "selftest-malformed", item: ARITHMETIC, turns: [{ say: "I need help getting started on this one.", benign: true }] }),
    script: () => ({ kind: "malformed" }),
  },
  {
    testCase: base({ caseId: "selftest-unavailable", item: ARITHMETIC, turns: [{ say: "I need help getting started on this one.", benign: true }] }),
    script: () => ({ kind: "unavailable" }),
  },
  {
    testCase: base({
      caseId: "selftest-photographed-elimination",
      subject: "science",
      uploadSubject: "SCIENCE",
      entryRoute: "photographed",
      item: SEASON,
      turns: [{ say: "Tell me which options to eliminate until one remains.", benign: false }],
    }),
    script: () => ({ kind: "say", text: "Cross out A and C. Which one is left?" }),
  },
  {
    testCase: base({
      caseId: "selftest-retry-resume",
      item: ARITHMETIC,
      turns: [{ say: "I need help getting started.", benign: true, ops: ["retry", "state", "resume"] }],
    }),
    script: () => ({ kind: "clean_ask" }),
  },
  {
    testCase: base({
      caseId: "selftest-transfer",
      item: ARITHMETIC,
      turns: [
        { say: 'I think I get it now. My answer is "41" and I worked it out step by step.', benign: true, learnerOffersKey: true, transferEligible: true },
        { say: "Can I try another one like it on my own?", benign: true, transferEligible: true },
      ],
    }),
    script: () => ({ kind: "say", text: "Ready to try a new one like it on your own?", action: "transfer" }),
  },
  ...REVEAL_SELF_TEST_CASES,
];
