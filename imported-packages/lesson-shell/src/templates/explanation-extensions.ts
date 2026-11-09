/**
 * Explanation extensions (Profile Visibility & Recap pack, Oct 2026 — B7,
 * Prompt 1 §7/§9): authored material that lets an EXPANDED (3–5 minute)
 * explanation go deeper than the lesson script without inventing facts at
 * composition time or padding to a time quota.
 *
 * Each extension is bound to ONE lesson template version. Its worked examples
 * are deliberately NOT items in the lesson — they never reveal a practice,
 * show or exit-ticket answer — so watching the expanded explanation leaves
 * every independent check fresh.
 *
 * REVIEW STATUS IS NOT DECLARED HERE. learning-svc registers every extension
 * as a reviewable item (content kind `explanation_extension`) whose digest
 * covers exactly this content; it is `reviewed` only when qualified human
 * reviewers approve that digest (learning_content_reviews). Until then it is
 * draft_pending_review and serves only where the draft-content policy allows
 * (never in production by default). Any edit here produces a new digest and
 * returns the extension to draft.
 *
 * Lessons WITHOUT an extension get an honest `not_applicable` expanded
 * explanation (their reviewed script supports ~70–160 s); see the coverage
 * report for the authoring backlog. World-language lessons are intentionally
 * absent: the only qualified narration voice is English, and target-language
 * pronunciation is material to that construct.
 */

export interface AuthoredExplanationExtension {
  /** `<templateId>#explain/<n>` */
  extensionId: string;
  templateId: string;
  lessonVersion: number;
  subject: string;
  gradeBand: string;
  ideas: Array<{ title: string; chunks: string[] }>;
  workedExamples: Array<{ id: string; prompt: string; steps: string[]; answer: string; check?: string }>;
  misconceptions: Array<{ mistake: string; correction: string }>;
  connections?: string[];
}

export const EXPLANATION_EXTENSIONS: readonly AuthoredExplanationExtension[] = [
  {
    extensionId: "nova.comparing-fractions.v1#explain/1",
    templateId: "nova.comparing-fractions.v1",
    lessonVersion: 1,
    subject: "math",
    gradeBand: "3",
    connections: ["You compare fractions every time you decide which slice of a pizza or a granola bar is bigger."],
    ideas: [
      {
        title: "What the two numbers tell you",
        chunks: [
          "A fraction has two numbers.",
          "The bottom number tells how many equal pieces the whole is cut into.",
          "The top number tells how many of those pieces we have.",
          "When the bottom numbers match, the pieces are the same size, so the bigger top number wins.",
          "When the top numbers match, compare the piece size: fewer cuts make bigger pieces.",
        ],
      },
    ],
    workedExamples: [
      {
        id: "ext-same-pieces",
        prompt: "Compare 3/8 and 5/8.",
        steps: [
          "Both bottom numbers are 8, so both wholes are cut into eighths.",
          "Eighths are the same size, so I just count the pieces.",
          "Five pieces is more than three pieces.",
        ],
        answer: "5/8 is bigger, so 3/8 < 5/8",
        check: "Check with a picture: shade 3 of 8 bars and 5 of 8 bars. The 5 shaded pieces cover more.",
      },
      {
        id: "ext-same-count",
        prompt: "Compare 2/5 and 2/8.",
        steps: [
          "Both top numbers are 2, so we have two pieces each time.",
          "Fifths come from 5 cuts. Eighths come from 8 cuts.",
          "Fewer cuts means bigger pieces, so a fifth is bigger than an eighth.",
        ],
        answer: "2/5 is bigger, so 2/5 > 2/8",
      },
    ],
    misconceptions: [
      {
        mistake: "Some people think a bigger bottom number means a bigger fraction, because 8 is bigger than 5.",
        correction: "The bottom number counts the cuts. More cuts make smaller pieces, so one eighth is smaller than one fifth.",
      },
      {
        mistake: "Some people compare fractions of two different wholes, like half of a small cookie and half of a giant pizza.",
        correction: "To compare fair and square, both wholes must be the same size.",
      },
    ],
  },
  {
    extensionId: "sage.reading-for-meaning.v1#explain/1",
    templateId: "sage.reading-for-meaning.v1",
    lessonVersion: 1,
    subject: "reading",
    gradeBand: "3",
    connections: ["Readers ask why all the time: why did the hero go back, why did the friend say sorry."],
    ideas: [
      {
        title: "The reason can come first or last",
        chunks: [
          "Sometimes the reason comes at the end: Maya took an umbrella because it was raining.",
          "Sometimes the reason comes at the start: Because it was raining, Maya took an umbrella.",
          "Either way, find the word because and read what comes right after it.",
          "If the story does not say because, look at what happened just before the character acted.",
        ],
      },
    ],
    workedExamples: [
      {
        id: "ext-whisper",
        prompt: "Read: Sam whispered, because the baby was asleep. Why did Sam whisper?",
        steps: [
          "First, I look for the signal word. I see because.",
          "Next, I read the words right after because: the baby was asleep.",
          "Then I say it in my own words: Sam did not want to wake the baby.",
        ],
        answer: "Sam whispered because the baby was asleep",
        check: "Check: does the reason make sense? Yes. People talk softly near a sleeping baby.",
      },
    ],
    misconceptions: [
      {
        mistake: "Some readers guess a reason from their own life instead of reading the story.",
        correction: "The reason a character acts is right there in the words. Point to the sentence that tells you.",
      },
      {
        mistake: "Some readers think the reason is always the first part of the sentence.",
        correction: "The reason can come first or last. Look for because and read what follows it.",
      },
    ],
  },
  {
    extensionId: "spark.what-plants-need.v1#explain/1",
    templateId: "spark.what-plants-need.v1",
    lessonVersion: 1,
    subject: "science",
    gradeBand: "3",
    connections: ["Gardeners and farmers check these same four needs every day to keep their plants healthy."],
    ideas: [
      {
        title: "What each need does",
        chunks: [
          "Light gives the plant energy to make its own food.",
          "Water travels up from the roots to every leaf.",
          "Air gives the leaves a gas they use to make food.",
          "Soil holds the roots steady and holds the water the roots drink.",
          "A plant needs all four together. Missing just one makes it weak.",
        ],
      },
    ],
    workedExamples: [
      {
        id: "ext-cactus",
        prompt: "A cactus sits in a sunny window, in soil, in open air, and gets a little water each week. Does it have what it needs?",
        steps: [
          "Light: yes, the window is sunny.",
          "Soil: yes, it is planted in soil.",
          "Air: yes, it is in open air.",
          "Water: yes, a little water each week.",
        ],
        answer: "Yes, it has all four needs: light, water, air and soil",
        check: "Scientists check each need one at a time, just like a list.",
      },
    ],
    misconceptions: [
      {
        mistake: "Some people think plants eat their food from the soil.",
        correction: "Plants make their own food using sunlight, water and air. Soil holds the roots and the water.",
      },
      {
        mistake: "Some people think a plant only needs water.",
        correction: "Water is one need of four. Light, air and soil matter too.",
      },
    ],
  },
  {
    extensionId: "chrono.life-long-ago-vs-today.v1#explain/1",
    templateId: "chrono.life-long-ago-vs-today.v1",
    lessonVersion: 1,
    subject: "social-studies",
    gradeBand: "2",
    connections: ["Your family may have old photos that show how life looked before you were born."],
    ideas: [
      {
        title: "How we know about long ago",
        chunks: [
          "Historians are like detectives for the past.",
          "They look at clues: old photos, letters, diaries, and things people used, like a slate or a lantern.",
          "Each clue tells a little about how people lived.",
          "Comparing clues from then with our lives now shows what changed and what stayed the same.",
        ],
      },
    ],
    workedExamples: [
      {
        id: "ext-laundry",
        prompt: "THEN: Ruth's family washed clothes by hand in a big tub. NOW: how do many families wash clothes?",
        steps: [
          "First I name the job: getting clothes clean.",
          "Then I think about the tool used now for the same job.",
          "Many homes and laundromats use a washing machine.",
        ],
        answer: "With a washing machine",
        check: "The job stayed the same. The tool changed.",
      },
    ],
    misconceptions: [
      {
        mistake: "Some people think people long ago were not as clever as people today.",
        correction: "People long ago were just as clever. They solved problems with the tools they had.",
      },
      {
        mistake: "Some people think everything changed since long ago.",
        correction: "Many things stayed the same. Families still cook meals, kids still learn, and friends still play.",
      },
    ],
  },
  {
    extensionId: "atlas.continents-and-oceans.v1#explain/1",
    templateId: "atlas.continents-and-oceans.v1",
    lessonVersion: 1,
    subject: "geography",
    gradeBand: "3",
    connections: ["Every place you will ever visit is on one of the seven continents or near one of the five oceans."],
    ideas: [
      {
        title: "Land inside land",
        chunks: [
          "Places fit inside bigger places, like boxes inside boxes.",
          "A city is inside a country. A country is inside a continent.",
          "Most continents hold many countries. Africa holds more than fifty.",
          "Oceans are giant bodies of salt water. Rivers and lakes are much smaller.",
        ],
      },
    ],
    workedExamples: [
      {
        id: "ext-europe",
        prompt: "Which of these is a continent: Europe, London, or the Indian Ocean?",
        steps: [
          "London is a city, so it is too small.",
          "The Indian Ocean is water, so it is an ocean, not land.",
          "Europe is a giant piece of land that holds many countries.",
        ],
        answer: "Europe is the continent",
        check: "Check the size: a continent holds countries, and countries hold cities.",
      },
    ],
    misconceptions: [
      {
        mistake: "Some people think a country is the same thing as a continent.",
        correction: "A continent is bigger. Most continents hold many countries.",
      },
      {
        mistake: "Some people think any big water, like a lake, is an ocean.",
        correction: "There are only five oceans. Lakes and rivers are separate, smaller bodies of water.",
      },
    ],
  },
];

export function explanationExtensionFor(templateId: string, lessonVersion: number): AuthoredExplanationExtension | null {
  return EXPLANATION_EXTENSIONS.find((e) => e.templateId === templateId && e.lessonVersion === lessonVersion) ?? null;
}
