import type { ExplainerLessonSource, ExplainerTutorSource } from "../src/compose.js";
import type { ExplainerProfile } from "../src/types.js";
import { deriveExplainerProfile } from "../src/profile.js";

/** The Nova anchor lesson (design §6) as a compose input fixture. */
export function novaLesson(): ExplainerLessonSource {
  return {
    title: "Comparing fractions",
    objective: "Learn to tell which of two fractions is bigger.",
    why: "Sharing fairly means knowing which piece is bigger.",
    already: ["Sharing fairly", "Counting pieces"],
    byEnd: "By the end, you'll be able to tell which fraction is bigger.",
    skillCode: "3.NF.d",
    nextUp: "Adding fractions with the same bottom number",
    steps: [
      { id: "s1", stage: "ready", kind: "welcome", prompt: "", hints: [] },
      {
        id: "s2",
        stage: "learn",
        kind: "teach",
        prompt: "A fraction has two numbers.",
        simplePrompt: "A fraction is two numbers.",
        title: "The big idea",
        chunks: [
          "The bottom number tells how many equal pieces.",
          "The top number tells how many we have.",
          "This bar shows one half. This bar shows one fourth.",
        ],
        vocab: ["whole", "equal pieces", "one half"],
        visual: {
          type: "bars",
          bars: [
            { den: 2, fill: 1, label: "one half" },
            { den: 4, fill: 1, label: "one fourth" },
          ],
        },
        hints: [],
      },
      {
        id: "s3",
        stage: "guided",
        kind: "guided",
        prompt: "Which is bigger — one half or one fourth?",
        simplePrompt: "Which is bigger: one half or one fourth?",
        choices: [
          { t: "One half", correct: true },
          { t: "One fourth" },
        ],
        hints: ["More pieces means smaller pieces!"],
        feedbackRight: "One half wins!",
        visual: {
          type: "bars",
          bars: [
            { den: 2, fill: 1, label: "one half" },
            { den: 4, fill: 1, label: "one fourth" },
          ],
        },
      },
      { id: "s4", stage: "reflect", kind: "reflect", prompt: "How did that feel?", hints: [] },
    ],
  };
}

export const NOVA_TUTOR: ExplainerTutorSource = { slug: "nova", name: "Nova", emoji: "🔢" };

export function neutralProfile(overrides: Partial<ExplainerProfile> = {}): ExplainerProfile {
  const base = deriveExplainerProfile({
    renderProfile: {
      readAloudAuto: false,
      chunking: false,
      reducedChoices: false,
      largeText: false,
      visualsFirst: false,
      simplifiedCopy: false,
      confidenceGoal: false,
      extraWaitTime: false,
    },
    pacing: "moderate",
    locale: "en",
    tutorSlug: "nova",
  });
  return { ...base, ...overrides };
}

export function composeArgs() {
  return {
    lesson: novaLesson(),
    profile: neutralProfile(),
    tutor: NOVA_TUTOR,
    lessonTemplateId: "nova-frac-compare-1",
    lessonVersion: 3,
    lessonContentHash: "sha256:abc123",
  };
}
