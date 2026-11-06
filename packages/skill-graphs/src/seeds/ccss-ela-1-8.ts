import type { SkillGraph } from "../types.js";

/**
 * Common Core State Standards — English Language Arts, Grades 1–8.
 * Source: http://www.corestandards.org/ELA-Literacy/ (released 2010,
 * public domain).
 *
 * Completes the K-8 ELA coverage required by
 * `scripts/curriculum-coverage-check.mjs`. K is already covered by
 * `ccss-ela-k.ts`. Each grade contributes representative skills from
 * the Reading Foundational (RF), Reading Literature (RL), Reading
 * Informational (RI), Language (L), and Speaking & Listening (SL)
 * strands.
 */
export const ccssEla1To8: SkillGraph = {
  id: "ccss-ela-1-8",
  title: "English Language Arts — Grades 1–8 (CCSS-aligned)",
  version: "1.0.0",
  source: "Common Core State Standards for ELA, Grades 1–8 (2010)",
  framework: "CCSS-ELA",
  subject: "ela",
  gradeBand: "1",
  skills: [
    // ---- Grade 1 ----
    {
      id: "ccss-ela.1.RF.3",
      title: "Decode words with grade-1 phonics patterns",
      description: "I can read words using my knowledge of letter sounds and word parts.",
      subject: "ela",
      gradeBand: "1",
      frameworkRefs: [{ framework: "CCSS-ELA", code: "1.RF.3" }],
      prerequisites: [],
      subDomain: "phonics-word-recognition",
      universeRefs: ["u.reading.ccss.rf-1-3"],
      evidenceStatements: [
        "Applies taught grade-1 phonics patterns to read unpracticed words, aloud, with a speech device, or by matching print to speech or pictures",
        "Uses word parts such as digraphs, vowel teams, and endings to work out an unfamiliar printed word",
      ],
      // Graph-local entry point: the true prerequisite
      // (ccss-ela.K.RF.3, kindergarten phonics) lives in the ccss-ela-k
      // graph, which this graph cannot reference.
      entryPoint: true,
    },
    {
      id: "ccss-ela.1.RL.2",
      title: "Retell a story using key details",
      description: "I can retell a story I read and share the main message.",
      subject: "ela",
      gradeBand: "1",
      frameworkRefs: [{ framework: "CCSS-ELA", code: "1.RL.2" }],
      prerequisites: [],
      subDomain: "literature",
      universeRefs: ["u.reading.ccss.rl-1-2"],
      evidenceStatements: [
        "Retells a grade-1 story in order with its key details, using speech, sign, props, or picture sequencing",
        "Tells or selects the story's central message or lesson and backs it with one detail from the story",
      ],
      // Graph-local entry point: the true prerequisite
      // (ccss-ela.K.RL.2, retelling with support) lives in the
      // k12w1-reading-k-8 graph, which this graph cannot reference.
      entryPoint: true,
    },
    {
      id: "ccss-ela.1.L.1",
      title: "Use complete sentences",
      description: "I can write or speak in complete sentences when I share an idea.",
      subject: "ela",
      gradeBand: "1",
      frameworkRefs: [{ framework: "CCSS-ELA", code: "1.L.1" }],
      prerequisites: [],
      subDomain: "sentence-construction",
      universeRefs: ["u.writing.ccss.l-1-1"],
      evidenceStatements: [
        "Speaks, signs, or writes a complete sentence with a naming part and a telling part when sharing an idea",
        "Turns a sentence fragment into a complete sentence by adding the missing part",
      ],
      // K12-2 annotation: graph-local entry point — this attested graph
      // has no earlier language-conventions skill for it to build on; the
      // K steps are K12-2 draft skills in k12w1-writing-k-8 (see
      // sme-review-writing.md). Evidence stays within this skill's
      // attested "complete sentences" scope; the umbrella entry's word-form
      // remainder is the draft skill ccss-writing.1.L.1.word-forms
      // (scope_conflict).
      entryPoint: true,
    },

    // ---- Grade 2 ----
    {
      id: "ccss-ela.2.RF.4",
      title: "Read with fluency to support comprehension",
      description: "I can read aloud smoothly so I understand what I'm reading.",
      subject: "ela",
      gradeBand: "2",
      frameworkRefs: [{ framework: "CCSS-ELA", code: "2.RF.4" }],
      prerequisites: ["ccss-ela.1.RF.3"],
      subDomain: "fluency",
      // Covers the RF.2.4 umbrella and RF.2.4b's accuracy-and-smoothness
      // side: the attested description IS reading aloud smoothly in
      // support of comprehension. RF.2.4b's expression and
      // successive-readings remainder is the draft skill
      // ccss-ela.2.RF.4.expression in the k12w1-reading-k-8 graph
      // (scope_conflict in the SME sheet); both list rf-2-4b.
      universeRefs: ["u.reading.ccss.rf-2-4", "u.reading.ccss.rf-2-4b"],
      evidenceStatements: [
        "Reads an on-level grade-2 text aloud or with a speech device with few errors and natural phrasing, at the learner's own pace",
        "Answers comprehension questions about the passage just read, showing the smooth reading carried meaning",
      ],
    },
    {
      id: "ccss-ela.2.RI.2",
      title: "Identify the main topic of an informational text",
      description: "I can tell what an informational text is mostly about.",
      subject: "ela",
      gradeBand: "2",
      frameworkRefs: [{ framework: "CCSS-ELA", code: "2.RI.2" }],
      prerequisites: [],
      subDomain: "informational-text",
      // Covers RI.2.2's whole-text main-topic half, which is what the
      // attested description teaches. The standard's paragraph-focus
      // remainder is the draft skill ccss-ela.2.RI.2.paragraphs in the
      // k12w1-reading-k-8 graph (scope_conflict in the SME sheet); both
      // list ri-2-2.
      universeRefs: ["u.reading.ccss.ri-2-2"],
      evidenceStatements: [
        "Names or selects the main topic of a multi-paragraph grade-2 text",
        "Given the main topic and a smaller detail from the same text, picks which one the whole text is mostly about",
      ],
      // Graph-local entry point: the true prerequisite
      // (ccss-ela.1.RI.2, grade-1 main topic) lives in the
      // k12w1-reading-k-8 graph, which this graph cannot reference.
      entryPoint: true,
    },
    {
      id: "ccss-ela.2.L.4",
      title: "Use context to figure out unknown words",
      description: "I can use the words around a new word to guess what it means.",
      subject: "ela",
      gradeBand: "2",
      frameworkRefs: [{ framework: "CCSS-ELA", code: "2.L.4" }],
      prerequisites: [],
      subDomain: "vocabulary",
      // Covers L.2.4a by parent extension: the attested description IS
      // sentence-level context clues. The umbrella's flexible-strategy
      // remainder is the draft skill ccss-ela.2.L.4.strategies in the
      // k12w1-reading-k-8 graph (scope_conflict in the SME sheet).
      universeRefs: ["u.reading.ccss.l-2-4", "u.reading.ccss.l-2-4a"],
      evidenceStatements: [
        "Uses the rest of the sentence to tell or select the meaning of an unknown word or phrase in grade-2 reading",
        "Points to or names the surrounding words that gave the clue",
      ],
      // Graph-local entry point: the true prerequisite
      // (ccss-ela.1.L.4a, grade-1 sentence-context clues) lives in the
      // k12w1-reading-k-8 graph.
      entryPoint: true,
    },

    // ---- Grade 3 ----
    {
      id: "ccss-ela.3.RL.2",
      title: "Recount stories and determine the central message",
      description: "I can retell a story and share the lesson the author wants me to learn.",
      subject: "ela",
      gradeBand: "3",
      frameworkRefs: [{ framework: "CCSS-ELA", code: "3.RL.2" }],
      prerequisites: ["ccss-ela.1.RL.2"],
      subDomain: "literature",
      universeRefs: ["u.reading.ccss.rl-3-2"],
      evidenceStatements: [
        "Recounts a fable, folktale, or myth from any culture in order, by telling, signing, or sequencing",
        "States the central message, lesson, or moral and explains how particular key details in the text build it, walking detail by detail",
      ],
    },
    {
      id: "ccss-ela.3.RI.7",
      title: "Use illustrations and text together",
      description: "I can use both the words and pictures in a text to learn information.",
      subject: "ela",
      gradeBand: "3",
      frameworkRefs: [{ framework: "CCSS-ELA", code: "3.RI.7" }],
      prerequisites: ["ccss-ela.2.RI.2"],
      subDomain: "informational-text",
      universeRefs: ["u.reading.ccss.ri-3-7"],
      evidenceStatements: [
        "Combines information from illustrations such as maps or photographs with the words of a grade-3 text to answer where, when, why, or how a key event occurs",
        "Shows which part of the answer came from the image and which from the words",
      ],
    },

    // ---- Grade 4 ----
    {
      id: "ccss-ela.4.RL.3",
      title: "Describe characters, settings, and events in depth",
      description:
        "I can describe a character or event using details from the story (thoughts, words, actions).",
      subject: "ela",
      gradeBand: "4",
      frameworkRefs: [{ framework: "CCSS-ELA", code: "4.RL.3" }],
      prerequisites: ["ccss-ela.3.RL.2"],
      subDomain: "literature",
      universeRefs: ["u.reading.ccss.rl-4-3"],
      evidenceStatements: [
        "Describes a character, setting, or event from a story or drama in depth, drawing on specific details such as a character's thoughts, words, or actions",
        "Chooses the textual details that reveal the most about the described element and explains what each shows",
      ],
    },
    {
      id: "ccss-ela.4.RI.2",
      title: "Determine the main idea and supporting details",
      description: "I can find the main idea of a text and the details that support it.",
      subject: "ela",
      gradeBand: "4",
      frameworkRefs: [{ framework: "CCSS-ELA", code: "4.RI.2" }],
      prerequisites: ["ccss-ela.2.RI.2"],
      subDomain: "informational-text",
      // Covers main idea + supporting details per the attested
      // description; the entry's summarizing remainder is the draft
      // skill ccss-ela.4.RI.2.summary in the k12w1-reading-k-8 graph
      // (scope_conflict in the SME sheet).
      universeRefs: ["u.reading.ccss.ri-4-2"],
      evidenceStatements: [
        "Infers and states the main idea of a grade-4 information text even when no single sentence announces it",
        "Justifies that main idea with key details drawn from different sections of the text, telling what each detail contributes",
      ],
    },

    // ---- Grade 5 ----
    {
      id: "ccss-ela.5.RL.6",
      title: "Describe point of view in narrative texts",
      description: "I can tell who is telling the story and how that changes what I learn.",
      subject: "ela",
      gradeBand: "5",
      frameworkRefs: [{ framework: "CCSS-ELA", code: "5.RL.6" }],
      prerequisites: ["ccss-ela.4.RL.3"],
      subDomain: "literature",
      universeRefs: ["u.reading.ccss.rl-5-6"],
      evidenceStatements: [
        "Describes how a narrator's or speaker's point of view influences the way events are described in a story or poem",
        "Shows how a scene would read differently if told from another participant's point of view",
      ],
    },
    {
      id: "ccss-ela.5.L.5",
      title: "Interpret figurative language",
      description: "I can figure out what similes, metaphors, and idioms mean in context.",
      subject: "ela",
      gradeBand: "5",
      frameworkRefs: [{ framework: "CCSS-ELA", code: "5.L.5" }],
      prerequisites: ["ccss-ela.2.L.4"],
      subDomain: "vocabulary",
      // Covers L.5.5a by parent extension: the attested description IS
      // interpreting similes, metaphors, and idioms in context. The
      // umbrella's word-relationships remainder is carried by the draft
      // skill ccss-ela.5.L.5c in the k12w1-reading-k-8 graph
      // (scope_conflict in the SME sheet).
      universeRefs: ["u.reading.ccss.l-5-5", "u.reading.ccss.l-5-5a"],
      evidenceStatements: [
        "Given a grade-5 passage containing a simile or metaphor, restates in plain words what the comparison says about its subject and names the two things being compared",
        "Meets an idiom in a story and tells or selects what the character actually did or meant, pointing to the surrounding sentences that confirm it",
      ],
    },

    // ---- Grade 6 ----
    {
      id: "ccss-ela.6.RI.6",
      title: "Determine author's point of view in informational text",
      description: "I can tell the author's purpose and how it shapes the text.",
      subject: "ela",
      gradeBand: "6",
      frameworkRefs: [{ framework: "CCSS-ELA", code: "6.RI.6" }],
      prerequisites: ["ccss-ela.4.RI.2"],
      subDomain: "informational-text",
      universeRefs: ["u.reading.ccss.ri-6-6"],
      evidenceStatements: [
        "Determines an author's point of view or purpose in a grade-6 information text",
        "Explains how that point of view or purpose is conveyed, citing the word choices, selections, or framing that carry it",
      ],
    },
    {
      id: "ccss-ela.6.RL.4",
      title: "Analyse word choice and tone",
      description:
        "I can explain how the words an author chooses shape the mood of a story or poem.",
      subject: "ela",
      gradeBand: "6",
      frameworkRefs: [{ framework: "CCSS-ELA", code: "6.RL.4" }],
      prerequisites: ["ccss-ela.5.L.5"],
      subDomain: "literature",
      // Covers RL.6.4's impact-of-word-choice half, which is what the
      // attested description teaches. The standard's
      // determine-figurative/connotative-meaning remainder is the draft
      // skill ccss-ela.6.RL.4.meaning in the k12w1-reading-k-8 graph
      // (scope_conflict in the SME sheet); both list rl-6-4.
      universeRefs: ["u.reading.ccss.rl-6-4"],
      evidenceStatements: [
        "Explains how an author's specific word choices build the mood of a scene, poem, or passage, citing the words that do the work",
        "Contrasts the author's word with a neutral synonym and tells what the original choice adds to the mood",
      ],
    },

    // ---- Grade 7 ----
    {
      id: "ccss-ela.7.RI.8",
      title: "Trace and evaluate an argument",
      description: "I can follow an author's argument and check whether it's well-supported.",
      subject: "ela",
      gradeBand: "7",
      frameworkRefs: [{ framework: "CCSS-ELA", code: "7.RI.8" }],
      prerequisites: ["ccss-ela.6.RI.6"],
      subDomain: "informational-text",
      universeRefs: ["u.reading.ccss.ri-7-8"],
      evidenceStatements: [
        "Given a grade-7 argument text, builds a map or list that pairs each claim with the sentences giving its reasons and evidence, marking any claim left bare",
        "Picks one claim and judges its support, saying whether the reason actually connects to it and whether the evidence is enough, then names the weakest link in the chain",
      ],
    },
    {
      id: "ccss-ela.7.SL.4",
      title: "Present claims with clear reasoning",
      description: "I can give a presentation with clear reasons and evidence.",
      subject: "ela",
      gradeBand: "7",
      frameworkRefs: [{ framework: "CCSS-ELA", code: "7.SL.4" }],
      prerequisites: [],
      subDomain: "expressive-language",
      universeRefs: ["u.speech.ccss.sl-7-4"],
      evidenceStatements: [
        "Presents a claim with reasons linked to it and relevant evidence that a partner can inspect, using speech, sign, AAC, or an equivalent accessible presentation mode.",
        "Explains how a selected piece of evidence supports a stated reason and responds to an accessible clarification about that link.",
      ],
      // Graph-local entry point: Presentation foundations such as ccss-ela.SL.6.4.speech are in the separate speech expansion graph; the existing graph’s empty prerequisite list is preserved.
      entryPoint: true,
    },

    // ---- Grade 8 ----
    {
      id: "ccss-ela.8.RL.5",
      title: "Compare structures of two texts",
      description:
        "I can compare how two stories are built (chapters, flashbacks, scenes) and explain the effect.",
      subject: "ela",
      gradeBand: "8",
      frameworkRefs: [{ framework: "CCSS-ELA", code: "8.RL.5" }],
      prerequisites: ["ccss-ela.6.RL.4"],
      subDomain: "literature",
      universeRefs: ["u.reading.ccss.rl-8-5"],
      evidenceStatements: [
        "Compares and contrasts the structure of two or more texts, naming each one's organizing devices such as chapters, flashbacks, or scenes",
        "Analyzes how each text's differing structure contributes to its meaning and style, with cited passages",
      ],
    },
    {
      id: "ccss-ela.8.RI.9",
      title: "Analyse conflicting information across sources",
      description: "I can compare two texts on the same topic and explain where they disagree.",
      subject: "ela",
      gradeBand: "8",
      frameworkRefs: [{ framework: "CCSS-ELA", code: "8.RI.9" }],
      prerequisites: ["ccss-ela.7.RI.8"],
      subDomain: "informational-text",
      universeRefs: ["u.reading.ccss.ri-8-9"],
      evidenceStatements: [
        "Analyzes a case where two or more texts provide conflicting information on the same topic",
        "Identifies whether each disagreement is a matter of fact or of interpretation, and shows the passages that collide",
      ],
    },
  ],
};
