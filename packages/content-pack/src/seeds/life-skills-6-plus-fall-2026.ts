/**
 * Life Skills, grade 6+ — Fall 2026.
 *
 * Hand-authored independent-living pack anchored on
 * `cec-life-skills-6-plus`: budgeting a small amount of money, reading
 * schedules and planning backwards from a departure time, ordering a
 * daily routine, kitchen safety, and practising a self-advocacy request.
 * Sequence: planning hook → guided money/time/routine work → a stretch
 * schedule-reading item.
 */
import type { ContentPack } from "../types.js";
import { sealAuthoredPack } from "../digest.js";

const CLOCK_SVG = `<svg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 60 60'><circle cx='30' cy='30' r='26' fill='#fff' stroke='#333' stroke-width='3'/><line x1='30' y1='30' x2='30' y2='14' stroke='#333' stroke-width='3'/><line x1='30' y1='30' x2='41' y2='34' stroke='#333' stroke-width='2'/><circle cx='30' cy='30' r='2' fill='#333'/></svg>`;
const BUS_SCHEDULE_SVG = `<svg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 140 80'><rect x='4' y='4' width='132' height='72' fill='#fff' stroke='#333' stroke-width='2'/><text x='70' y='18' font-size='10' text-anchor='middle' font-family='sans-serif' font-weight='bold'>Route 4 — Main St</text><line x1='4' y1='24' x2='136' y2='24' stroke='#333'/><text x='70' y='40' font-size='10' text-anchor='middle' font-family='sans-serif'>3:10 pm</text><text x='70' y='56' font-size='10' text-anchor='middle' font-family='sans-serif'>3:40 pm</text><text x='70' y='72' font-size='10' text-anchor='middle' font-family='sans-serif'>4:10 pm</text></svg>`;

const draft: Omit<ContentPack, "review"> = {
  id: "life-skills-6-plus-fall-2026",
  title: "Life Skills · Grade 6+ · Fall 2026",
  version: "1.0.0",
  schemaVersion: 1,
  subject: "life_skills",
  gradeBand: "6",
  skillGraphRefs: ["cec-life-skills-6-plus"],
  publisher: { name: "AIVO Curriculum Team", email: "curriculum@aivolearning.com" },
  license: "CC-BY-4.0",
  publishedAt: "2026-09-01T00:00:00Z",
  assets: [
    {
      id: "img-clock",
      kind: "inline_svg",
      src: CLOCK_SVG,
      alt: "A round wall clock with hour and minute hands.",
    },
    {
      id: "img-bus-schedule",
      kind: "inline_svg",
      src: BUS_SCHEDULE_SVG,
      alt: "A bus schedule for Route 4 at Main Street listing departures at 3:10 pm, 3:40 pm, and 4:10 pm.",
    },
  ],
  activities: [
    {
      id: "ls-6p-001",
      title: "A plan you can follow",
      skillId: "cec.ls.6.ef.plan",
      type: "narration",
      prompt:
        "A useful plan answers three questions: What is my goal? What is my first step? Who can I ask for help? Today you will practise planning with money, time, and daily routines.",
      difficulty: "intro",
    },
    {
      id: "ls-6p-002",
      title: "Stretch your money",
      skillId: "cec.ls.6.ef.plan",
      type: "multiple_choice",
      prompt:
        "You have $15. Lunch today costs $8, and the movie this weekend costs $10. Which plan actually works?",
      difficulty: "core",
      choices: [
        {
          id: "save",
          label: "Buy lunch for $8 and save the rest toward the movie",
          correct: true,
        },
        {
          id: "both",
          label: "Buy both now — $8 and $10 is only about $15",
          correct: false,
        },
        { id: "borrow", label: "Buy both and figure out the missing money later", correct: false },
      ],
    },
    {
      id: "ls-6p-003",
      title: "Order the morning",
      skillId: "cec.ls.6.daily.routine",
      type: "drag_drop",
      prompt: "Drag the steps of a school morning into an order that gets you out the door on time.",
      difficulty: "core",
      choices: [
        { id: "wake", label: "Wake up and get dressed", value: "slot-1" },
        { id: "eat", label: "Eat breakfast", value: "slot-2" },
        { id: "pack", label: "Pack your bag", value: "slot-3" },
        { id: "leave", label: "Leave for the bus", value: "slot-4" },
      ],
    },
    {
      id: "ls-6p-004",
      title: "Work backwards from the bus",
      skillId: "cec.ls.6.ef.time",
      type: "multiple_choice",
      prompt:
        "The bus leaves at 8:15, and the walk to the stop takes 20 minutes. What is the LATEST you should leave home?",
      difficulty: "core",
      assetRefs: ["img-clock"],
      choices: [
        { id: "755", label: "7:55", correct: true },
        { id: "805", label: "8:05", correct: false },
        { id: "815", label: "8:15", correct: false },
      ],
    },
    {
      id: "ls-6p-005",
      title: "Kitchen safety check",
      skillId: "cec.ls.6.daily.routine",
      type: "multiple_choice",
      prompt:
        "You are cooking pasta, and the pan's handle is sticking out over the edge of the stove. What should you do?",
      difficulty: "core",
      choices: [
        {
          id: "turn",
          label: "Turn the handle inward so nobody can knock the hot pan off",
          correct: true,
        },
        { id: "leave", label: "Leave it — you will be careful walking past", correct: false },
        { id: "towel", label: "Quickly grab the hot pan with a dish towel", correct: false },
      ],
    },
    {
      id: "ls-6p-006",
      title: "Ask for what you need",
      skillId: "cec.ls.6.advocacy.request",
      type: "voice",
      prompt:
        "Practise a clear, respectful request. Ask for help with a task, starting with 'Can you' or 'Could you'.",
      expectedAnswer: "can you help me|could you help me|can you please help|could you please help|i need help with",
      difficulty: "core",
    },
    {
      id: "ls-6p-007",
      title: "Catch the right bus",
      skillId: "cec.ls.6.community.navigate",
      type: "multiple_choice",
      prompt:
        "Read the Route 4 schedule. Your club ends at 3:20 pm, and the stop is right outside. Which bus is the FIRST one you can catch?",
      difficulty: "stretch",
      assetRefs: ["img-bus-schedule"],
      choices: [
        { id: "b340", label: "The 3:40 pm bus", correct: true },
        { id: "b310", label: "The 3:10 pm bus", correct: false },
        { id: "b410", label: "The 4:10 pm bus", correct: false },
      ],
    },
  ],
  defaultAdaptations: {
    maxOnScreenChoices: 4,
    extraThinkingTimeMs: 8000,
    forceSubtitles: true,
    reducedMotion: true,
    functioningLevels: ["STANDARD", "SUPPORTED", "LOW_VERBAL", "NON_VERBAL", "PRE_SYMBOLIC"],
  },
};

export const lifeSkills6PlusFall2026: ContentPack = sealAuthoredPack(draft, {
  reviewerId: "curriculum@aivo.local",
  reviewerName: "AIVO Curriculum Team",
  reviewedAt: "2026-09-01T00:00:00Z",
  standards: ["cec-life-skills-6-plus"],
  releaseNotes:
    "Initial authored release of Life Skills · Grade 6+ · Fall 2026.",
});
