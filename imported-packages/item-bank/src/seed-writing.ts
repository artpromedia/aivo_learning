/**
 * Writing item bank — production seed (Sprint 2).
 *
 * Items reference skillIds whose substring matches `writing` so the
 * coverage scanner attributes every item to the `writing` subject.
 * Open-response tasks carry a reviewed analytic rubric for the
 * production scoring paths in tutor-svc and assessment-svc.
 */
import type { Item, ItemVariant } from "./types.js";

const PUBLISHED = "2026-05-25T00:00:00Z";

function v(
  itemId: string,
  body: Record<string, unknown>,
  surfaceType: NonNullable<ItemVariant["surfaceType"]>,
): ItemVariant[] {
  return [
    {
      id: `${itemId}@1.0.0`,
      itemId,
      version: "1.0.0",
      status: "active",
      cohortWeight: 1,
      publishedAt: PUBLISHED,
      body,
      defectCount: 0,
      surfaceType,
    },
  ];
}

const DEFAULT_RUBRIC = {
  rubric: [
    { id: "purpose", description: "Addresses the prompt clearly.", weight: 0.4 },
    { id: "organization", description: "Ideas are organised logically.", weight: 0.3 },
    { id: "conventions", description: "Spelling, grammar, and punctuation.", weight: 0.3 },
  ],
};

export const WRITING_PRODUCTION_ITEMS: readonly Item[] = [
  // Kindergarten
  {
    id: "writing.k.w.1.opinion-book",
    skillId: "ccss-writing.K.W.1",
    variants: v(
      "writing.k.w.1.opinion-book",
      { stem: "Draw or write: What is your favourite book and why?", ...DEFAULT_RUBRIC },
      "scratchpad",
    ),
  },
  {
    id: "writing.k.w.3.event-tell",
    skillId: "ccss-writing.K.W.3",
    variants: v(
      "writing.k.w.3.event-tell",
      {
        stem: "Tell about something fun you did. Write or draw what happened first, next, last.",
        ...DEFAULT_RUBRIC,
      },
      "scratchpad",
    ),
  },

  // Grade 1
  {
    id: "writing.1.w.2.info-pet",
    skillId: "ccss-writing.1.W.2",
    variants: v(
      "writing.1.w.2.info-pet",
      {
        stem: "Write a few sentences telling facts about a pet (real or pretend).",
        ...DEFAULT_RUBRIC,
      },
      "math_expression",
    ),
  },
  {
    id: "writing.1.w.5.revise-help",
    skillId: "ccss-writing.1.W.5",
    variants: v(
      "writing.1.w.5.revise-help",
      {
        stem: "Read this sentence: 'I goed to the park.' Rewrite it correctly.",
        correctAnswer: "I went to the park.",
      },
      "math_expression",
    ),
  },

  // Grade 2
  {
    id: "writing.2.w.1.opinion-because",
    skillId: "ccss-writing.2.W.1",
    variants: v(
      "writing.2.w.1.opinion-because",
      {
        stem: "Should kids have homework? Write your opinion and use the word 'because'.",
        ...DEFAULT_RUBRIC,
      },
      "math_expression",
    ),
  },
  {
    id: "writing.2.w.3.narrative-bme",
    skillId: "ccss-writing.2.W.3",
    variants: v(
      "writing.2.w.3.narrative-bme",
      {
        stem: "Write a short story about a lost puppy. Include a beginning, middle, and end.",
        ...DEFAULT_RUBRIC,
      },
      "scratchpad",
    ),
  },

  // Grade 3
  {
    id: "writing.3.w.4.audience-task",
    skillId: "ccss-writing.3.W.4",
    variants: v(
      "writing.3.w.4.audience-task",
      { stem: "Write a thank-you note to a teacher who helped you this year.", ...DEFAULT_RUBRIC },
      "math_expression",
    ),
  },
  {
    id: "writing.3.spelling-friend",
    skillId: "ccss-writing.3.W.4",
    variants: v(
      "writing.3.spelling-friend",
      { stem: "Spell the word: f-r-i-e-n-d. (Type it.)", correctAnswer: "friend" },
      "math_expression",
    ),
  },

  // Grade 4
  {
    id: "writing.4.w.2.info-grouped",
    skillId: "ccss-writing.4.W.2",
    variants: v(
      "writing.4.w.2.info-grouped",
      {
        stem: "Write a short article about a planet. Group your facts (size, distance, atmosphere).",
        ...DEFAULT_RUBRIC,
      },
      "math_expression",
    ),
  },
  {
    id: "writing.4.w.5.revise-edit",
    skillId: "ccss-writing.4.W.5",
    variants: v(
      "writing.4.w.5.revise-edit",
      {
        stem: "Edit this sentence for clarity: 'me and my brother we runned fast and then jumped.'",
        correctAnswer: "My brother and I ran fast and then jumped.",
      },
      "math_expression",
    ),
  },

  // Grade 5
  {
    id: "writing.5.w.1.opinion-grouped",
    skillId: "ccss-writing.5.W.1",
    variants: v(
      "writing.5.w.1.opinion-grouped",
      {
        stem: "Argue for or against year-round school. Give two grouped reasons.",
        ...DEFAULT_RUBRIC,
      },
      "math_expression",
    ),
  },
  {
    id: "writing.5.linking-word",
    skillId: "ccss-writing.5.W.1",
    variants: v(
      "writing.5.linking-word",
      {
        stem: "Pick the best linking word: 'I like soccer; ___, I like reading too.'",
        choices: ["however", "because", "first"],
        correctAnswer: "however",
      },
      "choice_grid",
    ),
  },

  // Grade 6
  {
    id: "writing.6.w.2.informative",
    skillId: "ccss-writing.6.W.2",
    variants: v(
      "writing.6.w.2.informative",
      {
        stem: "Write two paragraphs explaining how a bicycle works. Include at least one fact and one definition.",
        ...DEFAULT_RUBRIC,
      },
      "math_expression",
    ),
  },
  {
    id: "writing.6.w.9.evidence-quote",
    skillId: "ccss-writing.6.W.9",
    variants: v(
      "writing.6.w.9.evidence-quote",
      {
        stem: "From the line 'The forest grew quiet as the storm approached,' which quote best shows tension?",
        choices: ["'The forest grew quiet'", "'as the storm approached'", "Both halves together"],
        correctAnswer: "Both halves together",
      },
      "choice_grid",
    ),
  },

  // Grade 7
  {
    id: "writing.7.w.1.argument-reasons",
    skillId: "ccss-writing.7.W.1",
    variants: v(
      "writing.7.w.1.argument-reasons",
      {
        stem: "Argue whether phones should be allowed in middle school. Give two reasons and address one counter-argument.",
        ...DEFAULT_RUBRIC,
      },
      "math_expression",
    ),
  },
  {
    id: "writing.7.thesis-strength",
    skillId: "ccss-writing.7.W.1",
    variants: v(
      "writing.7.thesis-strength",
      {
        stem: "Which is the strongest thesis statement?",
        choices: [
          "School lunches are okay.",
          "School lunches should include more fresh produce.",
          "School lunches exist.",
        ],
        correctAnswer: "School lunches should include more fresh produce.",
      },
      "choice_grid",
    ),
  },

  // Grade 8
  {
    id: "writing.8.w.4.coherent-style",
    skillId: "ccss-writing.8.W.4",
    variants: v(
      "writing.8.w.4.coherent-style",
      {
        stem: "Rewrite this informal sentence in a formal style: 'It's gonna be huge for the science team.'",
        correctAnswer: "This will be significant for the science team.",
      },
      "math_expression",
    ),
  },
  {
    id: "writing.8.w.5.revision-loop",
    skillId: "ccss-writing.8.W.5",
    variants: v(
      "writing.8.w.5.revision-loop",
      {
        stem: "After a first draft, the BEST next step is to ___.",
        choices: ["Publish it", "Read it aloud to catch unclear parts", "Throw it out"],
        correctAnswer: "Read it aloud to catch unclear parts",
      },
      "choice_grid",
    ),
  },
  {
    id: "writing.8.essay-conclusion",
    skillId: "ccss-writing.8.W.4",
    variants: v(
      "writing.8.essay-conclusion",
      {
        stem: "A strong essay conclusion should ___.",
        choices: [
          "Introduce new evidence",
          "Restate the thesis in a fresh way and close the argument",
          "Apologise for any mistakes",
        ],
        correctAnswer: "Restate the thesis in a fresh way and close the argument",
      },
      "choice_grid",
    ),
  },

  // Cross-grade craft items
  {
    id: "writing.craft.transition-words",
    skillId: "ccss-writing.3.W.4",
    variants: v(
      "writing.craft.transition-words",
      {
        stem: "Which transition word best signals 'in addition'?",
        choices: ["However", "Furthermore", "Although"],
        correctAnswer: "Furthermore",
      },
      "choice_grid",
    ),
  },
  {
    id: "writing.craft.audience-tone",
    skillId: "ccss-writing.5.W.1",
    variants: v(
      "writing.craft.audience-tone",
      {
        stem: "When writing for a kindergarten audience, the tone should be ___.",
        choices: ["Formal and technical", "Simple and friendly", "Sarcastic"],
        correctAnswer: "Simple and friendly",
      },
      "choice_grid",
    ),
  },

  // ---- Sprint 12: high-school depth (grades 9-12, CCSS Writing HS) ----
  // Grade 9
  {
    id: "writing.9.w.1.precise-claim",
    skillId: "ccss-writing.9.W.1",
    variants: [
      {
        id: "writing.9.w.1.precise-claim@1.0.0",
        itemId: "writing.9.w.1.precise-claim",
        version: "1.0.0",
        status: "active",
        cohortWeight: 1,
        publishedAt: "2026-09-01T00:00:00Z",
        body: {
          stem: "For an argument essay on school start times, which thesis states a precise, defensible claim?",
          choices: [
            "School start times are an interesting topic that affects many people.",
            "Our district should shift high-school start times to 8:30 a.m., because later starts improve adolescent sleep and attendance.",
            "Everyone knows schools start far too early.",
            "This essay will discuss the issue of school start times.",
          ],
          correctAnswer:
            "Our district should shift high-school start times to 8:30 a.m., because later starts improve adolescent sleep and attendance.",
        },
        defectCount: 0,
        surfaceType: "choice_grid",
      },
    ],
  },
  {
    id: "writing.9.w.2.explanatory-structure",
    skillId: "ccss-writing.9.W.2",
    variants: [
      {
        id: "writing.9.w.2.explanatory-structure@1.0.0",
        itemId: "writing.9.w.2.explanatory-structure",
        version: "1.0.0",
        status: "active",
        cohortWeight: 1,
        publishedAt: "2026-09-01T00:00:00Z",
        body: {
          stem: "A student is drafting an explanatory essay on how three renewable energy sources generate electricity. Which organizational plan best fits the task?",
          choices: [
            "A section for each energy source explaining its generation process, followed by a comparison of the three",
            "A chronological narrative of the student's visit to a local power plant",
            "An argument ranking the sources from best to worst, ending with a call to action",
            "A single long paragraph mixing details about all three sources in the order they come to mind",
          ],
          correctAnswer:
            "A section for each energy source explaining its generation process, followed by a comparison of the three",
        },
        defectCount: 0,
        surfaceType: "choice_grid",
      },
    ],
  },

  // Grade 10
  {
    id: "writing.10.w.5.contrast-transition",
    skillId: "ccss-writing.10.W.5",
    variants: [
      {
        id: "writing.10.w.5.contrast-transition@1.0.0",
        itemId: "writing.10.w.5.contrast-transition",
        version: "1.0.0",
        status: "active",
        cohortWeight: 1,
        publishedAt: "2026-09-01T00:00:00Z",
        body: {
          stem: "Draft: 'Recycling programs reduce landfill waste. Curbside pickup makes participation easy. Many residents still throw recyclables in the trash.' Which revision of the final sentence best signals its contrast with the first two?",
          choices: [
            "Even so, many residents still throw recyclables in the trash.",
            "Similarly, many residents still throw recyclables in the trash.",
            "As a result, many residents still throw recyclables in the trash.",
            "First, many residents still throw recyclables in the trash.",
          ],
          correctAnswer: "Even so, many residents still throw recyclables in the trash.",
        },
        defectCount: 0,
        surfaceType: "choice_grid",
      },
    ],
  },
  {
    id: "writing.10.w.7.narrow-research-question",
    skillId: "ccss-writing.10.W.7",
    variants: [
      {
        id: "writing.10.w.7.narrow-research-question@1.0.0",
        itemId: "writing.10.w.7.narrow-research-question",
        version: "1.0.0",
        status: "active",
        cohortWeight: 1,
        publishedAt: "2026-09-01T00:00:00Z",
        body: {
          stem: "A student's working research question is 'What is the history of medicine?' Which revision narrows it enough for a two-week research project?",
          choices: [
            "How did the introduction of penicillin change the treatment of bacterial infections in the decade after World War II?",
            "What is the history of medicine around the world?",
            "Why has medicine been important to people throughout history?",
            "What are all the diseases that humans have ever faced?",
          ],
          correctAnswer:
            "How did the introduction of penicillin change the treatment of bacterial infections in the decade after World War II?",
        },
        defectCount: 0,
        surfaceType: "choice_grid",
      },
    ],
  },

  // Grade 11
  {
    id: "writing.11.w.5.revise-concision",
    skillId: "ccss-writing.11.W.5",
    variants: [
      {
        id: "writing.11.w.5.revise-concision@1.0.0",
        itemId: "writing.11.w.5.revise-concision",
        version: "1.0.0",
        status: "active",
        cohortWeight: 1,
        publishedAt: "2026-09-01T00:00:00Z",
        body: {
          stem: "Which revision best tightens this sentence without changing its meaning: 'Due to the fact that the committee was in disagreement about the budget, a decision was not able to be reached at this point in time.'",
          choices: [
            "Because the committee disagreed about the budget, it could not reach a decision.",
            "The committee, being in disagreement about the budget at this point in time, was unable to arrive at a decision.",
            "A decision was not reached due to the fact of budget disagreement by the committee.",
            "The committee argued about many different things and never decided anything at all.",
          ],
          correctAnswer: "Because the committee disagreed about the budget, it could not reach a decision.",
        },
        defectCount: 0,
        surfaceType: "choice_grid",
      },
    ],
  },
  {
    id: "writing.11.w.1.counterclaim-rebuttal",
    skillId: "ccss-writing.11.W.1",
    variants: [
      {
        id: "writing.11.w.1.counterclaim-rebuttal@1.0.0",
        itemId: "writing.11.w.1.counterclaim-rebuttal",
        version: "1.0.0",
        status: "active",
        cohortWeight: 1,
        publishedAt: "2026-09-01T00:00:00Z",
        body: {
          stem: "An essay supporting a nighttime e-scooter curfew must address the counterclaim that curfews strand late-shift workers. Which response treats the counterclaim most fairly while still advancing the argument?",
          choices: [
            "Acknowledge the burden on late-shift workers and propose a commuter exemption, while showing that most late-night injuries involve recreational riders",
            "Dismiss the counterclaim on the grounds that people who ride scooters at night are simply irresponsible",
            "Omit the counterclaim entirely so readers are never exposed to the opposing view",
            "Concede the entire counterclaim and withdraw the thesis to avoid controversy",
          ],
          correctAnswer:
            "Acknowledge the burden on late-shift workers and propose a commuter exemption, while showing that most late-night injuries involve recreational riders",
        },
        defectCount: 0,
        surfaceType: "choice_grid",
      },
    ],
  },

  // Grade 12
  {
    id: "writing.12.w.8.source-authority",
    skillId: "ccss-writing.12.W.8",
    variants: [
      {
        id: "writing.12.w.8.source-authority@1.0.0",
        itemId: "writing.12.w.8.source-authority",
        version: "1.0.0",
        status: "active",
        cohortWeight: 1,
        publishedAt: "2026-09-01T00:00:00Z",
        body: {
          stem: "For a policy paper on microplastics in drinking water, which source carries the most authority for establishing current contamination levels?",
          choices: [
            "A peer-reviewed study published this year in an environmental-science journal",
            "A national newspaper's opinion column arguing for stricter water regulation",
            "A water-filter manufacturer's white paper on contamination risks",
            "A widely shared social-media infographic summarizing news headlines",
          ],
          correctAnswer: "A peer-reviewed study published this year in an environmental-science journal",
        },
        defectCount: 0,
        surfaceType: "choice_grid",
      },
    ],
  },
  {
    id: "writing.12.w.8.paraphrase-citation",
    skillId: "ccss-writing.12.W.8",
    variants: [
      {
        id: "writing.12.w.8.paraphrase-citation@1.0.0",
        itemId: "writing.12.w.8.paraphrase-citation",
        version: "1.0.0",
        status: "active",
        cohortWeight: 1,
        publishedAt: "2026-09-01T00:00:00Z",
        body: {
          stem: "A source states: 'Urban tree canopies can lower summer surface temperatures by up to 12 degrees Celsius.' Which use of this material in a research paper avoids plagiarism?",
          choices: [
            "Paraphrasing it as 'shade from city trees can cut summer surface temperatures by as much as 12 degrees' and citing the source",
            "Copying the sentence word for word without quotation marks or a citation",
            "Using it without citation because everyone already knows trees cool cities",
            "Changing 'lower' to 'reduce' so the sentence counts as original and needs no citation",
          ],
          correctAnswer:
            "Paraphrasing it as 'shade from city trees can cut summer surface temperatures by as much as 12 degrees' and citing the source",
        },
        defectCount: 0,
        surfaceType: "choice_grid",
      },
    ],
  },
];
