import type { SkillGraph } from "../types.js";

/**
 * ASHA-aligned Speech & Language — Grades K–2 graph for Echo.
 *
 * Fills the K/1/2 gap between `asha-speech-early` (all PRE_K) and
 * `asha-speech-school-age` (grades 3–8): before this graph, the K-2
 * production speech items (asha.speech.K.* / .1.* / .2.*) had no skill
 * node at their band in any graph Echo references.
 *
 * Source: ASHA's publicly published developmental communication
 * milestones for ages 5–8 (kindergarten through second grade) and the
 * practice-portal school-age spoken-language domains (phonological
 * awareness, semantics, syntax/morphology, pragmatics) plus the
 * speech-sound-production ("SSD") domain the sibling school-age graph
 * anchors to. ASHA publishes no numbered code taxonomy, so
 * `frameworkRefs` codes are descriptive domain paths in the same style
 * the attested `asha-speech-early` and `asha-speech-school-age` graphs
 * use.
 *
 * Skill areas mirror the shipping K-2 item bank exactly:
 *   K — phonological awareness (first sounds, rhyme), vocabulary
 *   1 — phonological awareness (syllables), consonant blends, grammar
 *   2 — vocabulary (word relations), multisyllabic words, pragmatics
 *
 * Skills are educational communication goals, not clinical targets;
 * prerequisites stay within this graph (validateGraph enforces this).
 */
export const ashaSpeechK2: SkillGraph = {
  id: "asha-speech-k-2",
  title: "Speech & Language — Grades K-2 (ASHA-aligned)",
  version: "1.0.0",
  source:
    "ASHA developmental communication milestones (ages 5-8) and practice-portal spoken-language domains",
  framework: "ASHA",
  subject: "speech",
  gradeBand: "K",
  status: "reviewed",
  skills: [
    // ---- Kindergarten ----
    {
      id: "asha.speech.K.phonological-awareness",
      title: "Match beginning sounds and rhymes",
      description:
        "I can tell when two words start with the same sound and pick words that rhyme.",
      subject: "speech",
      gradeBand: "K",
      frameworkRefs: [
        { framework: "ASHA", code: "Phonological-Awareness/Onset-Rhyme" },
      ],
      prerequisites: [],
    },
    {
      id: "asha.speech.K.vocabulary",
      title: "Name and sort everyday words",
      description:
        "I can name common objects and tell which group a word belongs to, like animals or foods.",
      subject: "speech",
      gradeBand: "K",
      frameworkRefs: [{ framework: "ASHA", code: "SAL/Semantic/Categories" }],
      prerequisites: [],
    },

    // ---- Grade 1 ----
    {
      id: "asha.speech.1.phonological-awareness",
      title: "Count syllables in spoken words",
      description: "I can clap out and count the syllables in words I hear.",
      subject: "speech",
      gradeBand: "1",
      frameworkRefs: [
        { framework: "ASHA", code: "Phonological-Awareness/Syllables" },
      ],
      prerequisites: ["asha.speech.K.phonological-awareness"],
    },
    {
      id: "asha.speech.1.blends",
      title: "Hear and say consonant blends",
      description:
        "I can hear and say both sounds at the start of words like 'stop' and 'frog'.",
      subject: "speech",
      gradeBand: "1",
      frameworkRefs: [{ framework: "ASHA", code: "SSD/Consonant-Clusters" }],
      prerequisites: ["asha.speech.K.phonological-awareness"],
    },
    {
      id: "asha.speech.1.grammar",
      title: "Use regular plural forms",
      description:
        "I can add -s to a word to talk about more than one, like 'cats' and 'dogs'.",
      subject: "speech",
      gradeBand: "1",
      frameworkRefs: [
        { framework: "ASHA", code: "SAL/Syntax-Morphology/Plurals" },
      ],
      prerequisites: ["asha.speech.K.vocabulary"],
    },

    // ---- Grade 2 ----
    {
      id: "asha.speech.2.vocabulary",
      title: "Use opposites and related words",
      description:
        "I can pair a word with its opposite and choose the word that best fits a sentence.",
      subject: "speech",
      gradeBand: "2",
      frameworkRefs: [{ framework: "ASHA", code: "SAL/Semantic/Relations" }],
      prerequisites: ["asha.speech.K.vocabulary"],
    },
    {
      id: "asha.speech.2.syllables",
      title: "Say longer words syllable by syllable",
      description:
        "I can break a longer word like 'butterfly' into syllables and say it clearly.",
      subject: "speech",
      gradeBand: "2",
      frameworkRefs: [{ framework: "ASHA", code: "SSD/Multisyllabic-Words" }],
      prerequisites: ["asha.speech.1.phonological-awareness"],
    },
    {
      id: "asha.speech.2.pragmatics",
      title: "Use greetings and take turns in conversation",
      description:
        "I can greet people, say goodbye politely, and take turns when talking with a friend.",
      subject: "speech",
      gradeBand: "2",
      frameworkRefs: [
        { framework: "ASHA", code: "SAL/Pragmatics/Social-Conventions" },
      ],
      prerequisites: ["asha.speech.K.vocabulary"],
    },
  ],
};
