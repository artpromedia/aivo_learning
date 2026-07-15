/**
 * STEM Engineering, Grades 3-5 — Fall 2026.
 *
 * Hand-authored engineering-design pack anchored on
 * `ngss-engineering-design-3-5` (NGSS 3-5-ETS1): defining a problem with
 * criteria and constraints, comparing possible solutions against those
 * criteria, and improving a design from fair-test results. Runs a single
 * design story — a paper bridge for a toy car — so learners carry one
 * problem through the whole ask→imagine→plan→create→improve loop.
 */
import type { ContentPack } from "../types.js";
import { sealAuthoredPack } from "../digest.js";

const BRIDGE_SVG = `<svg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 80 40'><rect x='2' y='26' width='14' height='12' fill='#a86'/><rect x='64' y='26' width='14' height='12' fill='#a86'/><path d='M16 27 h48' stroke='#68a' stroke-width='4'/><path d='M16 27 q24 -18 48 0' stroke='#68a' stroke-width='2' fill='none'/><rect x='34' y='21' width='12' height='6' fill='#e55'/><circle cx='37' cy='28' r='2' fill='#222'/><circle cx='43' cy='28' r='2' fill='#222'/></svg>`;
const TEST_CHART_SVG = `<svg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 80 50'><line x1='10' y1='5' x2='10' y2='42' stroke='#333' stroke-width='2'/><line x1='10' y1='42' x2='74' y2='42' stroke='#333' stroke-width='2'/><rect x='18' y='30' width='10' height='12' fill='#9cf'/><rect x='36' y='18' width='10' height='24' fill='#8c5'/><rect x='54' y='26' width='10' height='16' fill='#fc6'/><text x='18' y='48' font-size='6' fill='#333'>flat</text><text x='34' y='48' font-size='6' fill='#333'>folded</text><text x='54' y='48' font-size='6' fill='#333'>rolled</text></svg>`;

const draft: Omit<ContentPack, "review"> = {
  id: "stem-engineering-3-5-fall-2026",
  title: "STEM Engineering · Grades 3-5 · Fall 2026",
  version: "1.0.0",
  schemaVersion: 1,
  subject: "stem_engineering",
  gradeBand: "3",
  skillGraphRefs: ["ngss-engineering-design-3-5"],
  publisher: { name: "AIVO Curriculum Team", email: "curriculum@aivolearning.com" },
  license: "CC-BY-4.0",
  publishedAt: "2026-09-01T00:00:00Z",
  assets: [
    {
      id: "img-bridge",
      kind: "inline_svg",
      src: BRIDGE_SVG,
      alt: "A paper bridge between two blocks with a toy car crossing it.",
    },
    {
      id: "img-test-chart",
      kind: "inline_svg",
      src: TEST_CHART_SVG,
      alt: "A bar chart comparing flat, folded, and rolled paper bridges; the folded bar is tallest.",
    },
  ],
  activities: [
    {
      id: "stem-35-001",
      title: "Engineers start with a problem",
      skillId: "ngss.eng.3-5.ETS1-1",
      type: "narration",
      prompt:
        "Engineers do not start with an answer — they start with a problem. Your problem: build a paper bridge between two blocks that a toy car can cross. The CRITERIA (what success looks like): the bridge holds the car. The CONSTRAINTS (the limits): one sheet of paper, no tape.",
      difficulty: "intro",
      assetRefs: ["img-bridge"],
    },
    {
      id: "stem-35-002",
      title: "Criteria or constraint?",
      skillId: "ngss.eng.3-5.ETS1-1",
      type: "multiple_choice",
      prompt: "For the paper-bridge problem, which of these is a CONSTRAINT — a limit on how you may build?",
      difficulty: "core",
      choices: [
        { id: "one-sheet", label: "You may use only one sheet of paper and no tape", correct: true },
        { id: "holds", label: "The bridge must hold the toy car", correct: false },
        { id: "pretty", label: "The bridge should look nice", correct: false },
      ],
    },
    {
      id: "stem-35-003",
      title: "Compare the plans",
      skillId: "ngss.eng.3-5.ETS1-2",
      type: "multiple_choice",
      prompt:
        "Maya suggests laying the paper FLAT. Deion suggests FOLDING it into a zigzag (accordion). Which reason best supports Deion's plan?",
      difficulty: "core",
      choices: [
        {
          id: "folds-strong",
          label: "Folds act like beams — zigzag paper resists bending more than flat paper",
          correct: true,
        },
        { id: "faster", label: "Folding is faster than laying the paper flat", correct: false },
        { id: "looks", label: "A zigzag bridge looks more like a real bridge", correct: false },
      ],
    },
    {
      id: "stem-35-004",
      title: "Read the fair test",
      skillId: "ngss.eng.3-5.ETS1-3.iterate",
      type: "multiple_choice",
      prompt:
        "The class tested three bridges with marbles until each collapsed. The chart shows: flat held 4, folded held 12, rolled held 8. What does this fair test tell you?",
      difficulty: "core",
      assetRefs: ["img-test-chart"],
      choices: [
        {
          id: "folded-best",
          label: "The folded design met the strength criterion best — build on that one",
          correct: true,
        },
        { id: "rolled-best", label: "The rolled design is strongest because it looks like a log", correct: false },
        { id: "no-info", label: "The test tells us nothing because every bridge eventually fell", correct: false },
      ],
    },
    {
      id: "stem-35-005",
      title: "What makes a test fair?",
      skillId: "ngss.eng.3-5.ETS1-3.iterate",
      type: "multiple_choice",
      prompt:
        "To compare the three bridges fairly, what must stay the SAME in every test?",
      difficulty: "core",
      choices: [
        {
          id: "same-setup",
          label: "Everything except the bridge design — same blocks, same gap, same marbles",
          correct: true,
        },
        { id: "same-person", label: "Only the person dropping the marbles", correct: false },
        { id: "nothing", label: "Nothing — changing lots of things at once saves time", correct: false },
      ],
    },
    {
      id: "stem-35-006",
      title: "Improve it",
      skillId: "ngss.eng.3-5.ETS1-3.iterate",
      type: "voice",
      prompt:
        "Your folded bridge held 12 marbles, then sagged in the middle. Say ONE change you would try next to make it stronger.",
      expectedAnswer:
        "more folds|smaller folds|fold it again|double the paper|add a support|support in the middle|make the folds deeper|shorten the gap|stack two sheets|add a pillar|fold tighter",
      difficulty: "core",
    },
    {
      id: "stem-35-007",
      title: "The improve loop never ends",
      skillId: "ngss.eng.3-5.ETS1-2",
      type: "multiple_choice",
      prompt:
        "After improving, your new bridge holds 20 marbles — but now it is too bumpy for the car to drive across. What should an engineer do next?",
      difficulty: "stretch",
      choices: [
        {
          id: "balance",
          label: "Redesign to meet BOTH criteria — strong enough AND smooth enough to drive on",
          correct: true,
        },
        { id: "done", label: "Declare victory — 20 marbles beats the record, so the job is done", correct: false },
        { id: "give-up", label: "Give up — a bridge cannot be strong and smooth at the same time", correct: false },
      ],
    },
  ],
  defaultAdaptations: {
    maxOnScreenChoices: 3,
    extraThinkingTimeMs: 8000,
    forceSubtitles: true,
    reducedMotion: true,
    functioningLevels: ["STANDARD", "SUPPORTED", "LOW_VERBAL", "NON_VERBAL", "PRE_SYMBOLIC"],
  },
};

export const stemEngineering35Fall2026: ContentPack = sealAuthoredPack(draft, {
  reviewerId: "curriculum@aivo.local",
  reviewerName: "AIVO Curriculum Team",
  reviewedAt: "2026-09-01T00:00:00Z",
  standards: ["ngss-engineering-design-3-5"],
  releaseNotes:
    "Initial authored release of STEM Engineering · Grades 3-5 · Fall 2026.",
});
