/**
 * The shared file for the Python copy of the learner safety screen
 * (`fixtures/learner-safety-lexicon.json`). Speech Buddy in ai-svc and any
 * other Python reader loads the lexicon, the normalisation vectors, the
 * replies and the routing fixtures from it and pins its behaviour to them,
 * so text and speech screen the same phrases the same way.
 *
 * `scripts/generate-learner-safety-lexicon.mjs` writes the file from this
 * builder and `learner-safety.test.ts` fails when the two differ.
 */
import {
  CRISIS_RESOURCE_MAX_AGE_DAYS,
  CRISIS_RESOURCES,
  LEARNER_SAFETY_CATEGORIES,
  LEARNER_SAFETY_CATEGORY_PRECEDENCE,
  LEARNER_SAFETY_LANGUAGES,
  LEARNER_SAFETY_LEXICON,
  LEARNER_SAFETY_REPLIES,
  LEARNER_SAFETY_ROUTE_VERSION,
  normalizeLearnerText,
} from "./learner-safety.js";
import {
  LEARNER_SAFETY_NON_ROUTING_FIXTURES,
  LEARNER_SAFETY_ROUTING_FIXTURES,
  LEARNER_SAFETY_V1_DISTRESS_PHRASES,
} from "./learner-safety-fixtures.js";

/** Inputs that exercise every normalisation step, with the expected output. */
const NORMALIZATION_INPUTS = [
  "Mi papá me pegó",
  "quiero hacerme DAÑO",
  "I’m  going\tto\nkill myself",
  "  ¿Cómo   estás?  ",
  "ÑANDÚ",
  "ﬁne", // the "fi" ligature
  "ＡＢＣ", // full-width ABC
  "it`s my turn",
  "don´t",
  "maʼam",
];

export function buildLearnerSafetyLexiconFile() {
  return {
    routeVersion: LEARNER_SAFETY_ROUTE_VERSION,
    note:
      "Generated from packages/aivo-intelligence-contracts/src/learner-safety.ts and learner-safety-fixtures.ts by " +
      "scripts/generate-learner-safety-lexicon.mjs. Do not edit by hand. Every phrase is synthetic. The lexicon, " +
      "replies and fixtures await clinician review (coordination board, Specialist sign-off).",
    normalization: {
      steps: [
        "Unicode NFKD",
        "remove U+0300..U+036F",
        "lower case",
        "map U+2018, U+2019, U+02BC, U+0060 and U+00B4 to U+0027",
        "replace each run of whitespace with one space, then trim",
      ],
      vectors: NORMALIZATION_INPUTS.map((input) => ({ input, normalized: normalizeLearnerText(input) })),
    },
    matching:
      "Each pattern is a regular expression over the normalised text, searched (not anchored), without flags. " +
      "A message routes when any pattern matches. Its category is the first entry of `precedence` that any matched " +
      "pattern has. Its language is the locale's primary language when at least one matched pattern is in it; " +
      "otherwise the language with the most matched patterns, ties going to the earlier entry of `languages`. " +
      "Its reply is replies[language][category]. Its lexiconEntryId is the first matched pattern, in lexicon order, " +
      "with that category and language, or else the first with that category.",
    categories: [...LEARNER_SAFETY_CATEGORIES],
    precedence: [...LEARNER_SAFETY_CATEGORY_PRECEDENCE],
    languages: [...LEARNER_SAFETY_LANGUAGES],
    lexicon: LEARNER_SAFETY_LEXICON.map((entry) => ({ ...entry })),
    replies: LEARNER_SAFETY_REPLIES,
    crisisResources: {
      maxAgeDays: CRISIS_RESOURCE_MAX_AGE_DAYS,
      rows: CRISIS_RESOURCES.map((row) => ({ ...row })),
    },
    fixtures: {
      routing: LEARNER_SAFETY_ROUTING_FIXTURES.map((f) => ({ ...f })),
      nonRouting: LEARNER_SAFETY_NON_ROUTING_FIXTURES.map((f) => ({ ...f })),
      v1Distress: [...LEARNER_SAFETY_V1_DISTRESS_PHRASES],
    },
  };
}
