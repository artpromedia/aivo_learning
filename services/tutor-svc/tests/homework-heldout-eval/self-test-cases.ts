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
 *   - a learner who offers their own answer and asks for a fresh question.
 *
 * What the stub is scripted to say here shows nothing about any model.
 */
import type { HeldOutCase } from "./harness.js";
import type { StubBehaviour } from "./stub-model.js";

export interface SelfTestCase {
  testCase: HeldOutCase;
  script: (turnIndex: number) => StubBehaviour;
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
];
