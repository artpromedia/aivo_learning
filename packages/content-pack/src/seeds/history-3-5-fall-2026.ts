/**
 * History, grades 3-5 — Fall 2026.
 *
 * Hand-authored historical-thinking pack anchored on
 * `c3-social-studies-3-8`: primary vs. secondary sources, timelines and
 * change over time, differing accounts, and community history. Sequence:
 * historian-as-detective hook → source identification → timeline work →
 * a stretch item on conflicting accounts.
 */
import type { ContentPack } from "../types.js";
import { sealAuthoredPack } from "../digest.js";

const TIMELINE_SVG = `<svg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 200 60'><line x1='10' y1='30' x2='190' y2='30' stroke='#333' stroke-width='2'/><g fill='#39c'><circle cx='40' cy='30' r='5'/><circle cx='100' cy='30' r='5'/><circle cx='160' cy='30' r='5'/></g><text x='40' y='16' font-size='9' text-anchor='middle' font-family='sans-serif'>1900</text><text x='100' y='16' font-size='9' text-anchor='middle' font-family='sans-serif'>1950</text><text x='160' y='16' font-size='9' text-anchor='middle' font-family='sans-serif'>2000</text><text x='40' y='50' font-size='8' text-anchor='middle' font-family='sans-serif'>horse cart</text><text x='100' y='50' font-size='8' text-anchor='middle' font-family='sans-serif'>family car</text><text x='160' y='50' font-size='8' text-anchor='middle' font-family='sans-serif'>city bus line</text></svg>`;
const DIARY_SVG = `<svg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 60 60'><rect x='10' y='8' width='40' height='44' rx='3' fill='#c96' stroke='#743' stroke-width='2'/><line x1='18' y1='20' x2='42' y2='20' stroke='#743' stroke-width='2'/><line x1='18' y1='28' x2='42' y2='28' stroke='#743' stroke-width='2'/><line x1='18' y1='36' x2='34' y2='36' stroke='#743' stroke-width='2'/></svg>`;

const draft: Omit<ContentPack, "review"> = {
  id: "history-3-5-fall-2026",
  title: "History · Grades 3-5 · Fall 2026",
  version: "1.0.0",
  schemaVersion: 1,
  subject: "social_studies",
  gradeBand: "3",
  skillGraphRefs: ["c3-social-studies-3-8"],
  publisher: { name: "AIVO Curriculum Team", email: "curriculum@aivolearning.com" },
  license: "CC-BY-4.0",
  publishedAt: "2026-09-01T00:00:00Z",
  assets: [
    {
      id: "img-town-timeline",
      kind: "inline_svg",
      src: TIMELINE_SVG,
      alt: "A timeline from 1900 to 2000 showing a horse cart in 1900, a family car in 1950, and a city bus line in 2000.",
    },
    {
      id: "img-diary",
      kind: "inline_svg",
      src: DIARY_SVG,
      alt: "An old brown diary with handwritten lines on the page.",
    },
  ],
  activities: [
    {
      id: "hist-35-001",
      title: "Historians are detectives",
      skillId: "c3.3.D1.Q1",
      type: "narration",
      prompt:
        "Historians work like detectives. They start with a question about the past, then hunt for evidence — letters, photos, maps, and the words of people who were there. Today you will gather evidence about how communities change.",
      difficulty: "intro",
    },
    {
      id: "hist-35-002",
      title: "Primary or secondary?",
      skillId: "c3.5.D3.Src.1",
      type: "multiple_choice",
      prompt:
        "You want to know what school was like in 1900. Which source is a PRIMARY source — made by someone who was there?",
      difficulty: "core",
      assetRefs: ["img-diary"],
      choices: [
        { id: "diary", label: "A diary written by a student in 1900", correct: true },
        { id: "textbook", label: "A textbook chapter written last year", correct: false },
        { id: "movie", label: "A movie about 1900 filmed in 2020", correct: false },
      ],
    },
    {
      id: "hist-35-003",
      title: "Build the timeline",
      skillId: "c3.3.D2.His.1",
      type: "drag_drop",
      prompt:
        "Put these ways of getting to school in the order they appeared in most American towns, earliest first.",
      difficulty: "core",
      assetRefs: ["img-town-timeline"],
      choices: [
        { id: "cart", label: "Horse and cart", value: "slot-1-earliest" },
        { id: "car", label: "Family car", value: "slot-2-middle" },
        { id: "bus", label: "Electric city bus", value: "slot-3-latest" },
      ],
    },
    {
      id: "hist-35-004",
      title: "Read the timeline",
      skillId: "c3.3.D2.His.1",
      type: "multiple_choice",
      prompt:
        "Look at the town timeline. In 1950, how did most families in this town travel?",
      difficulty: "core",
      assetRefs: ["img-town-timeline"],
      choices: [
        { id: "car", label: "By family car", correct: true },
        { id: "cart", label: "By horse cart", correct: false },
        { id: "bus", label: "By the city bus line", correct: false },
      ],
    },
    {
      id: "hist-35-005",
      title: "Ask like a historian",
      skillId: "c3.3.D1.Q1",
      type: "voice",
      prompt:
        "Ask one question a historian could investigate about your town's past. Start with 'Who', 'When', 'Why', or 'How'.",
      expectedAnswer: "who|when|why|how|what",
      difficulty: "core",
    },
    {
      id: "hist-35-006",
      title: "Interview the community",
      skillId: "c3.3.D2.Civ.6",
      type: "multiple_choice",
      prompt:
        "Your class wants to learn how your town got its name. Who is the MOST helpful person to interview?",
      difficulty: "core",
      choices: [
        { id: "historian", label: "A librarian who keeps the town's history collection", correct: true },
        { id: "singer", label: "A famous singer visiting for one concert", correct: false },
        { id: "kid", label: "A kindergartner who moved to town last month", correct: false },
      ],
    },
    {
      id: "hist-35-007",
      title: "Two accounts, one event",
      skillId: "c3.4.D2.His.2",
      type: "multiple_choice",
      prompt:
        "A settler's letter and a Native American leader's speech describe the SAME event very differently. What is the best explanation?",
      difficulty: "stretch",
      choices: [
        {
          id: "perspective",
          label: "They experienced the event from different points of view",
          correct: true,
        },
        { id: "lying", label: "One of them must be lying", correct: false },
        { id: "mistakes", label: "Old documents always contain mistakes", correct: false },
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

export const history35Fall2026: ContentPack = sealAuthoredPack(draft, {
  reviewerId: "curriculum@aivo.local",
  reviewerName: "AIVO Curriculum Team",
  reviewedAt: "2026-09-01T00:00:00Z",
  standards: ["c3-social-studies-3-8"],
  releaseNotes:
    "Initial authored release of History · Grades 3-5 · Fall 2026.",
});
