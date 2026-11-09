import type { SkillGraph } from "../types.js";

/**
 * Common Core State Standards — English Language Arts, Kindergarten.
 * Source: http://www.corestandards.org/ELA-Literacy/ (2010, public domain).
 *
 * Starter seed for Sage. Covers Reading Foundational Skills (RF), a
 * Literature comprehension anchor (RL.K.1), and Writing-Opinion (W.K.1).
 * The full K–5 graph ships with the curriculum-content team's pack.
 */
export const ccssElaKindergarten: SkillGraph = {
  id: "ccss-ela-k",
  title: "English Language Arts — Kindergarten (CCSS-aligned)",
  version: "1.0.0",
  source: "Common Core State Standards for ELA, Kindergarten (2010)",
  framework: "CCSS-ELA",
  subject: "ela",
  gradeBand: "K",
  skills: [
    {
      id: "ccss-ela.K.RF.1",
      title: "Print concepts",
      description:
        "I can show how books and writing work — left to right, top to bottom, page by page.",
      subject: "ela",
      gradeBand: "K",
      frameworkRefs: [{ framework: "CCSS-ELA", code: "RF.K.1" }],
      prerequisites: [],
      subDomain: "print-concepts",
      // Covers RF.K.1a by parent extension: the attested description IS
      // directionality (left to right, top to bottom, page by page).
      universeRefs: ["u.reading.ccss.rf-k-1", "u.reading.ccss.rf-k-1a"],
      evidenceStatements: [
        "Holds a book right side up, opens it to the beginning, and shows where to start reading (pointing or eye gaze counts)",
        "Tracks or points word by word from left to right, sweeps to the next line down, and turns pages front to back",
      ],
      // Deliberate entry point: print concepts open the K reading
      // foundational ladder.
      entryPoint: true,
    },
    {
      id: "ccss-ela.K.RF.2",
      title: "Phonological awareness",
      description: "I can hear and play with sounds and syllables in spoken words.",
      subject: "ela",
      gradeBand: "K",
      frameworkRefs: [{ framework: "CCSS-ELA", code: "RF.K.2" }],
      prerequisites: [],
      subDomain: "phonological-awareness",
      universeRefs: ["u.reading.ccss.rf-k-2"],
      evidenceStatements: [
        "Shows with claps, taps, or a switch press how many word parts a spoken word has",
        "Points to or says which of two spoken words begins with a named sound",
      ],
      // Deliberate entry point: phonological awareness is spoken-language
      // work that opens its own ladder.
      entryPoint: true,
    },
    {
      id: "ccss-ela.K.RF.3",
      title: "Phonics and word recognition",
      description: "I can use letter-sound matches to read short words.",
      subject: "ela",
      gradeBand: "K",
      frameworkRefs: [{ framework: "CCSS-ELA", code: "RF.K.3" }],
      prerequisites: ["ccss-ela.K.RF.1", "ccss-ela.K.RF.2"],
      subDomain: "phonics-word-recognition",
      universeRefs: ["u.reading.ccss.rf-k-3"],
      evidenceStatements: [
        "Blends letter sounds to read a short word aloud, with a speech device, or by building it from letter tiles",
        "Matches a spoken CVC word to its printed form from a set of three choices",
      ],
    },
    {
      id: "ccss-ela.K.RL.1",
      title: "Ask and answer questions about a story",
      description: "I can ask and answer questions about important parts of a story.",
      subject: "ela",
      gradeBand: "K",
      frameworkRefs: [{ framework: "CCSS-ELA", code: "RL.K.1" }],
      prerequisites: ["ccss-ela.K.RF.1"],
      subDomain: "literature",
      universeRefs: ["u.reading.ccss.rl-k-1"],
      evidenceStatements: [
        "With a prompt, asks a question about a story using words, signs, or a communication device",
        "Answers a who, what, or where question about a key story detail by speaking, signing, or pointing to a picture",
      ],
    },
    {
      id: "ccss-ela.K.W.1",
      title: "Share an opinion in writing",
      description: "I can draw, dictate, or write to tell my opinion about a topic or book.",
      subject: "ela",
      gradeBand: "K",
      frameworkRefs: [{ framework: "CCSS-ELA", code: "W.K.1" }],
      prerequisites: ["ccss-ela.K.RF.3"],
      subDomain: "opinion-argument",
      universeRefs: ["u.writing.ccss.w-k-1"],
      evidenceStatements: [
        "Tells an opinion about a book or topic by dictating, drawing, or writing, and names what the opinion is about",
        "Chooses between two stated opinions the one that matches their own and shows why with a picture or word",
      ],
    },
  ],
};
