import type { SkillGraph } from "../types.js";

/**
 * K12-2 Wave 1 — writing universe expansion graph (K-8).
 *
 * New DRAFT skills for every writing universe entry that no existing seed
 * skill covers (docs/curriculum/k12-2/manifest-writing.json), authored
 * against data/k12-universe/writing.json per
 * docs/curriculum/k12-2/CONVENTIONS.md. One file spans the whole K-8
 * wave so cross-grade prerequisites stay within one graph
 * (validateGraph rejects cross-graph references). Grades are authored
 * in ascending order.
 *
 * Registered as an EMPTY skeleton by the integrating session so the
 * per-subject authoring slices never have to edit src/index.ts;
 * the subject slice fills in the skills.
 *
 * Everything here is DRAFT (provenance ai_drafted, reviewer null) —
 * no attestation, review fields unsigned.
 */
export const k12w1WritingK8: SkillGraph = {
  id: "k12w1-writing-k-8",
  title: "Writing — K-8 universe expansion (K12-2 Wave 1, draft)",
  version: "0.1.0",
  source: "K12-2 Wave 1 — authored against data/k12-universe/writing.json",
  framework: "CCSS-ELA",
  subject: "writing",
  gradeBand: "K",
  // Promoted draft → reviewed on 2026-11-06 at the project owner's direction
  // ("banks/graphs are all approved"): the content review is recorded
  // upstream; this flips only the serving gate (isServableGraph).
  status: "reviewed",
  skills: [
    // ---- Kindergarten ----
    // Handwriting & transcription (Aivo-scope: no CCSS code exists for
    // these; frameworkRefs stay empty by design).
    {
      id: "aivo.writing.K.three-finger-grip",
      title: "Hold a writing tool with a steady grip",
      description:
        "I can hold my pencil or crayon with three fingers and keep my paper still with my other hand.",
      subject: "writing",
      gradeBand: "K",
      frameworkRefs: [],
      prerequisites: [],
      subDomain: "handwriting-transcription",
      universeRefs: ["u.writing.aivo.handwriting-transcription.k.three-finger-grip"],
      evidenceStatements: [
        "Picks up a pencil, crayon, or stylus with a three-finger (tripod) grip and keeps the grip while making marks or tracing a line",
        "Steadies the paper or tablet with the helping hand while the writing hand moves",
        "Where a tripod grip is not accessible, uses an adapted grip aid or tool position that keeps strokes controlled",
      ],
      // Entry point: opens the handwriting-transcription strand.
      entryPoint: true,
    },
    {
      id: "aivo.writing.K.copy-letters-top-down",
      title: "Copy letters starting at the top",
      description: "I can look at a letter and copy it, starting my lines at the top.",
      subject: "writing",
      gradeBand: "K",
      frameworkRefs: [],
      prerequisites: ["aivo.writing.K.three-finger-grip"],
      subDomain: "handwriting-transcription",
      universeRefs: ["u.writing.aivo.handwriting-transcription.k.copy-letters-top-down"],
      evidenceStatements: [
        "Copies familiar uppercase and lowercase letters from a model closely enough that an adult can name each one",
        "Starts most letter strokes at the top and pulls downward, on paper or a tablet",
        "Where handwriting is not accessible, selects or assembles the matching letter form, then traces its stroke path with a finger or stylus",
      ],
    },
    {
      id: "aivo.writing.K.print-first-name",
      title: "Write your first name",
      description:
        "I can write my first name so others can read it, with a capital only at the start.",
      subject: "writing",
      gradeBand: "K",
      frameworkRefs: [],
      prerequisites: ["aivo.writing.K.copy-letters-top-down"],
      subDomain: "handwriting-transcription",
      universeRefs: ["u.writing.aivo.handwriting-transcription.k.print-first-name"],
      evidenceStatements: [
        "Prints their first name without a model, readable to an adult, with a capital first letter and lowercase letters after it",
        "Where unaided printing is not yet accessible, builds the name in order with letter tiles or stamps and then writes or traces it",
      ],
    },
    {
      id: "aivo.writing.K.type-own-name",
      title: "Type your name one letter at a time",
      description: "I can find the letters of my name on a keyboard and press them in order.",
      subject: "writing",
      gradeBand: "K",
      frameworkRefs: [],
      prerequisites: [],
      subDomain: "handwriting-transcription",
      universeRefs: ["u.writing.aivo.handwriting-transcription.k.type-own-name"],
      evidenceStatements: [
        "Finds and presses or selects the letters of their first name in order on a keyboard or AAC letter board",
        "Checks the screen and tells or shows whether the typed name matches their own name",
      ],
      // Graph-local entry point: the true prerequisite (recognizing and
      // naming letters) lives in the attested ELA reading graphs, which
      // this graph cannot reference.
      entryPoint: true,
    },

    // Sentence construction — L.K.1 lettered parts, then the umbrella.
    {
      id: "ccss-writing.K.L.1b",
      title: "Use everyday naming and action words",
      description: "I can use naming words and action words when I talk about pictures and things.",
      subject: "writing",
      gradeBand: "K",
      frameworkRefs: [{ framework: "CCSS-ELA", code: "L.K.1b" }],
      prerequisites: [],
      subDomain: "sentence-construction",
      universeRefs: ["u.writing.ccss.l-k-1b"],
      evidenceStatements: [
        "Names people, places, or things in a picture with everyday nouns, by speech, sign, or AAC",
        "Says or selects the action word that tells what someone in a picture is doing",
      ],
      // Graph-local entry point: the true prerequisite (oral vocabulary
      // foundations) lives in the attested ELA and speech graphs.
      entryPoint: true,
    },
    {
      id: "ccss-writing.K.L.1c",
      title: "Make naming words mean more than one",
      description: "I can change a naming word to tell about more than one, like cat and cats.",
      subject: "writing",
      gradeBand: "K",
      frameworkRefs: [{ framework: "CCSS-ELA", code: "L.K.1c" }],
      prerequisites: ["ccss-writing.K.L.1b"],
      subDomain: "sentence-construction",
      universeRefs: ["u.writing.ccss.l-k-1c"],
      evidenceStatements: [
        "Shown one object and then several, says, signs, or selects the singular and plural forms, adding /s/ or /es/",
        "Sorts picture cards into one and more-than-one groups and gives each group's word form",
      ],
    },
    {
      id: "ccss-writing.K.L.1d",
      title: "Ask with question words",
      description: "I can use words like who, what, and where to ask about things I want to know.",
      subject: "writing",
      gradeBand: "K",
      frameworkRefs: [{ framework: "CCSS-ELA", code: "L.K.1d" }],
      prerequisites: ["ccss-writing.K.L.1b"],
      subDomain: "sentence-construction",
      universeRefs: ["u.writing.ccss.l-k-1d"],
      evidenceStatements: [
        "Asks or assembles a question using who, what, where, when, why, or how about a picture or story",
        "Responds to another person's question word with the right kind of answer, such as a person for who and a place for where",
      ],
    },
    {
      id: "ccss-writing.K.L.1e",
      title: "Use little position words",
      description: "I can use words like in, on, and off to tell where things are or where they go.",
      subject: "writing",
      gradeBand: "K",
      frameworkRefs: [{ framework: "CCSS-ELA", code: "L.K.1e" }],
      prerequisites: ["ccss-writing.K.L.1b"],
      subDomain: "sentence-construction",
      universeRefs: ["u.writing.ccss.l-k-1e"],
      evidenceStatements: [
        "Follows and gives directions that use common prepositions, such as putting a block in, on, or under a cup",
        "Says or selects the preposition that matches a shown position or movement",
      ],
    },
    {
      id: "ccss-writing.K.L.1f",
      title: "Say whole sentences and stretch them",
      description: "I can say a whole sentence and then make it longer by adding more.",
      subject: "writing",
      gradeBand: "K",
      frameworkRefs: [{ framework: "CCSS-ELA", code: "L.K.1f" }],
      prerequisites: ["ccss-writing.K.L.1b"],
      subDomain: "sentence-construction",
      universeRefs: ["u.writing.ccss.l-k-1f"],
      evidenceStatements: [
        "Produces a complete sentence about a shared activity by speech, sign, or AAC, or assembles one from word cards",
        "Expands their own sentence when asked to tell more, adding where, when, or what kind",
      ],
    },
    {
      id: "ccss-writing.K.L.1a",
      title: "Print many letters",
      description: "I can print many of the letters I know, big and small.",
      subject: "writing",
      gradeBand: "K",
      frameworkRefs: [{ framework: "CCSS-ELA", code: "L.K.1a" }],
      prerequisites: ["aivo.writing.K.copy-letters-top-down"],
      subDomain: "sentence-construction",
      universeRefs: ["u.writing.ccss.l-k-1a"],
      evidenceStatements: [
        "Prints many uppercase and lowercase letters legibly, with a model nearby if needed",
        "Where printing is not accessible, forms letters another way, such as arranging magnetic letters and tracing each shape",
      ],
    },
    {
      id: "ccss-writing.K.L.1",
      title: "Put your words together the right way",
      description: "I can put my words together the right way when I speak or write my ideas.",
      subject: "writing",
      gradeBand: "K",
      frameworkRefs: [{ framework: "CCSS-ELA", code: "L.K.1" }],
      // Prerequisites close over every letter the evidence exercises:
      // plurals (1c), question words (1d), position words (1e), complete
      // sentences (1f), printing (1a).
      prerequisites: [
        "ccss-writing.K.L.1a",
        "ccss-writing.K.L.1c",
        "ccss-writing.K.L.1d",
        "ccss-writing.K.L.1e",
        "ccss-writing.K.L.1f",
      ],
      subDomain: "sentence-construction",
      universeRefs: ["u.writing.ccss.l-k-1"],
      evidenceStatements: [
        "While telling or dictating about a picture, uses plurals, question words, or position words correctly inside complete sentences",
        "Picks the version of a short sentence that sounds right, such as 'the dogs run' over 'the dogs runs'",
      ],
    },

    // Sentence construction — L.K.2 lettered parts, then the umbrella.
    {
      id: "ccss-writing.K.L.2a",
      title: "Start sentences with a capital",
      description:
        "I can begin a sentence with a capital letter and write I as a capital every time.",
      subject: "writing",
      gradeBand: "K",
      frameworkRefs: [{ framework: "CCSS-ELA", code: "L.K.2a" }],
      prerequisites: ["ccss-writing.K.L.1a"],
      subDomain: "sentence-construction",
      universeRefs: ["u.writing.ccss.l-k-2a"],
      evidenceStatements: [
        "When writing or assembling a sentence, uses a capital letter for the first word and for the word I",
        "Points to the letter that should be a capital in a sentence shown in all lowercase",
      ],
    },
    {
      id: "ccss-writing.K.L.2b",
      title: "Name the stop marks",
      description: "I can point to a period, question mark, or exclamation point and say its name.",
      subject: "writing",
      gradeBand: "K",
      frameworkRefs: [{ framework: "CCSS-ELA", code: "L.K.2b" }],
      prerequisites: ["ccss-writing.K.L.1f"],
      subDomain: "sentence-construction",
      universeRefs: ["u.writing.ccss.l-k-2b"],
      evidenceStatements: [
        "Points to or selects the period, the question mark, and the exclamation point when each is named",
        "Names or signs the end mark found at the end of a sentence in a familiar book",
      ],
    },
    {
      id: "ccss-writing.K.L.2c",
      title: "Write the letter for a sound",
      description: "I can hear a sound and write or pick the letter that makes it.",
      subject: "writing",
      gradeBand: "K",
      frameworkRefs: [{ framework: "CCSS-ELA", code: "L.K.2c" }],
      prerequisites: ["ccss-writing.K.L.1a"],
      subDomain: "sentence-construction",
      universeRefs: ["u.writing.ccss.l-k-2c"],
      evidenceStatements: [
        "Writes or selects the letter for most consonant sounds when the sound is said aloud",
        "Writes or selects a letter for the short vowel sound heard in the middle of a spoken word such as 'cat'",
      ],
    },
    {
      id: "ccss-writing.K.L.2d",
      title: "Spell it the way it sounds",
      description: "I can write a simple word by listening to its sounds one at a time.",
      subject: "writing",
      gradeBand: "K",
      frameworkRefs: [{ framework: "CCSS-ELA", code: "L.K.2d" }],
      prerequisites: ["ccss-writing.K.L.2c"],
      subDomain: "sentence-construction",
      universeRefs: ["u.writing.ccss.l-k-2d"],
      evidenceStatements: [
        "Breaks a spoken consonant-vowel-consonant word into sounds and writes or assembles a letter for each sound in order",
        "Reads back their own sound spelling so a listener can tell what word was meant",
      ],
    },
    {
      id: "ccss-writing.K.L.2",
      title: "Use writing rules in your own work",
      description:
        "I can use capitals, stop marks, and sound spelling when I make my own writing.",
      subject: "writing",
      gradeBand: "K",
      frameworkRefs: [{ framework: "CCSS-ELA", code: "L.K.2" }],
      prerequisites: ["ccss-writing.K.L.2a", "ccss-writing.K.L.2b", "ccss-writing.K.L.2d"],
      subDomain: "sentence-construction",
      universeRefs: ["u.writing.ccss.l-k-2"],
      evidenceStatements: [
        "In a dictated, assembled, or handwritten sentence of their own, starts with a capital, spells simple words by sound, and adds an end mark chosen from a set",
        "Points to one place in a shared sentence where a writing rule was followed",
      ],
    },

    // Composing, revising, research — W.K codes without an existing skill.
    {
      id: "ccss-writing.K.W.2",
      title: "Teach about a topic with pictures and words",
      description:
        "I can pick a topic I know and use drawing, telling, or writing to share facts about it.",
      subject: "writing",
      gradeBand: "K",
      frameworkRefs: [{ framework: "CCSS-ELA", code: "W.K.2" }],
      prerequisites: [],
      subDomain: "informative",
      universeRefs: ["u.writing.ccss.w-k-2"],
      evidenceStatements: [
        "Produces a piece about a familiar topic by drawing, dictating, writing, or assembling picture-and-word cards, and names the topic",
        "Includes at least one true piece of information about the topic and shares the piece with someone",
      ],
      // Graph-local entry point: the sibling K composing skills (W.K.1,
      // W.K.3) live in the attested ccss-writing-k-8 and ccss-ela-k
      // graphs, which this graph cannot reference.
      entryPoint: true,
    },
    {
      id: "ccss-writing.K.W.5",
      title: "Make your writing stronger with help",
      description: "I can listen to questions about my writing and add a detail that makes it better.",
      subject: "writing",
      gradeBand: "K",
      frameworkRefs: [{ framework: "CCSS-ELA", code: "W.K.5" }],
      prerequisites: ["ccss-writing.K.W.2"],
      subDomain: "revision",
      universeRefs: ["u.writing.ccss.w-k-5"],
      evidenceStatements: [
        "After a peer or adult asks a question about their piece, adds a detail by drawing, dictating, writing, or selecting",
        "Tells, signs, or shows which part of the piece the new detail made clearer",
      ],
    },
    {
      id: "ccss-writing.K.W.6",
      title: "Explore digital tools for writing",
      description:
        "I can try tools on a tablet or computer to help make and share a piece of writing.",
      subject: "writing",
      gradeBand: "K",
      frameworkRefs: [{ framework: "CCSS-ELA", code: "W.K.6" }],
      prerequisites: ["ccss-writing.K.W.2", "aivo.writing.K.type-own-name"],
      subDomain: "revision",
      universeRefs: ["u.writing.ccss.w-k-6"],
      evidenceStatements: [
        "With adult support, adds letters, words, or pictures to a piece using a keyboard, touchscreen, or speech-to-text",
        "Helps publish the piece, such as printing it or adding it to a class collection, and shows it to someone",
      ],
    },
    {
      id: "ccss-writing.K.W.7",
      title: "Explore one topic together and write about it",
      description:
        "I can work with my class to learn about one topic and add my part to our writing.",
      subject: "writing",
      gradeBand: "K",
      frameworkRefs: [{ framework: "CCSS-ELA", code: "W.K.7" }],
      prerequisites: ["ccss-writing.K.W.2"],
      subDomain: "research",
      universeRefs: ["u.writing.ccss.w-k-7"],
      evidenceStatements: [
        "During a shared project, contributes an idea, drawing, dictated sentence, or assembled caption about the group's topic",
        "Tells or shows one thing the group learned from the books or sources explored together",
      ],
    },
    {
      id: "ccss-writing.K.W.8",
      title: "Answer a question with what you know or find",
      description:
        "I can think about what I did or look at a source we read to answer a question.",
      subject: "writing",
      gradeBand: "K",
      frameworkRefs: [{ framework: "CCSS-ELA", code: "W.K.8" }],
      prerequisites: ["ccss-writing.K.W.2"],
      subDomain: "research",
      universeRefs: ["u.writing.ccss.w-k-8"],
      evidenceStatements: [
        "Answers a question by drawing, dictating, writing, or selecting, from what they remember doing or seeing",
        "With support, finds the answer in a provided book, picture, or chart and shows where it was found",
      ],
    },
    {
      // Scope remainder of the attested ccss-writing.K.W.3 ("draw or
      // write about something that happened, in order"): W.K.3 also asks
      // for a reaction to what happened, which that description does not
      // teach (scope_conflict in the SME sheet). Both skills list the
      // entry.
      id: "ccss-writing.K.W.3.reaction",
      title: "Add your reaction to a story",
      description: "I can show how I felt about the thing that happened in my story.",
      subject: "writing",
      gradeBand: "K",
      frameworkRefs: [{ framework: "CCSS-ELA", code: "W.K.3" }],
      prerequisites: [],
      subDomain: "narrative",
      universeRefs: ["u.writing.ccss.w-k-3"],
      evidenceStatements: [
        "Adds a reaction to the event in their piece by telling, signing, selecting a feeling word or symbol, or drawing it",
        "Points to or tells which part of the event the reaction goes with",
      ],
      // Graph-local entry point: the true prerequisite (the attested
      // ccss-writing.K.W.3 narrative skill) lives in the attested
      // ccss-writing-k-8 graph, which this graph cannot reference.
      entryPoint: true,
    },

    // ---- Grade 1 ----
    // Handwriting & transcription (Aivo-scope).
    {
      id: "aivo.writing.1.space-between-words",
      title: "Leave spaces between words",
      description: "I can write a sentence with a clear space between each word.",
      subject: "writing",
      gradeBand: "1",
      frameworkRefs: [],
      prerequisites: ["aivo.writing.K.print-first-name"],
      subDomain: "handwriting-transcription",
      universeRefs: ["u.writing.aivo.handwriting-transcription.1.space-between-words"],
      evidenceStatements: [
        "Writes or assembles a sentence of three or more words with a visible space between every pair of words, using a finger or spacer tool if helpful",
        "Finds the spot where a space is missing in a run-together sentence",
      ],
    },
    {
      id: "aivo.writing.1.fix-wrong-letter",
      title: "Fix just the letter that went wrong",
      description:
        "I can erase or backspace one wrong letter and write it again, without starting over.",
      subject: "writing",
      gradeBand: "1",
      frameworkRefs: [],
      prerequisites: ["aivo.writing.K.copy-letters-top-down"],
      subDomain: "handwriting-transcription",
      universeRefs: ["u.writing.aivo.handwriting-transcription.1.fix-wrong-letter"],
      evidenceStatements: [
        "On noticing a wrong letter, erases or backspaces only that letter and rewrites it, keeping the rest of the word",
        "Keeps working on the same piece after fixing a mistake, on paper or on a keyboard",
      ],
    },
    {
      id: "aivo.writing.1.type-short-words",
      title: "Type short words with spaces",
      description: "I can type little words letter by letter and press the space bar between them.",
      subject: "writing",
      gradeBand: "1",
      frameworkRefs: [],
      prerequisites: ["aivo.writing.K.type-own-name"],
      subDomain: "handwriting-transcription",
      universeRefs: ["u.writing.aivo.handwriting-transcription.1.type-short-words"],
      evidenceStatements: [
        "Types dictated two-to-four-letter words on a keyboard, pressing each letter in order",
        "Presses the space bar exactly once between words when typing a short phrase",
      ],
    },

    // Sentence construction — L.1.1 lettered parts. The parent standard's
    // existing skill (ccss-ela.1.L.1, "Use complete sentences") does not
    // teach these letters, so each gets its own skill (see the SME sheet's
    // parent-standard decisions).
    {
      id: "ccss-writing.1.L.1a",
      title: "Print the whole alphabet",
      description: "I can print every uppercase and lowercase letter so people can read them.",
      subject: "writing",
      gradeBand: "1",
      frameworkRefs: [{ framework: "CCSS-ELA", code: "L.1.1a" }],
      prerequisites: ["ccss-writing.K.L.1a"],
      subDomain: "sentence-construction",
      universeRefs: ["u.writing.ccss.l-1-1a"],
      evidenceStatements: [
        "Prints all 26 uppercase and all 26 lowercase letters legibly when they are dictated in mixed order",
        "Where printing is not accessible, selects or arranges any asked-for letter and traces its form",
      ],
    },
    {
      id: "aivo.writing.1.print-letters-memory",
      title: "Print letters from memory, right on the lines",
      description:
        "I can print any letter without a model and put tall, small, and tail letters in the right spots.",
      subject: "writing",
      gradeBand: "1",
      frameworkRefs: [],
      prerequisites: ["ccss-writing.1.L.1a"],
      subDomain: "handwriting-transcription",
      universeRefs: ["u.writing.aivo.handwriting-transcription.1.print-letters-memory"],
      evidenceStatements: [
        "Prints dictated uppercase and lowercase letters from memory, with no model in view",
        "Places tall letters like t, small letters like a, and tail letters like g correctly between the writing lines",
        "Where handwriting is not accessible, picks the correctly placed letter from examples and traces it",
      ],
    },
    {
      id: "ccss-writing.1.L.1b",
      title: "Use names, naming words, and owner words",
      description: "I can use naming words, special names like Rosa, and owner words like Rosa's.",
      subject: "writing",
      gradeBand: "1",
      frameworkRefs: [{ framework: "CCSS-ELA", code: "L.1.1b" }],
      prerequisites: ["ccss-writing.K.L.1b"],
      subDomain: "sentence-construction",
      universeRefs: ["u.writing.ccss.l-1-1b"],
      evidenceStatements: [
        "Sorts words or pictures into everyday naming words and special names that need capitals",
        "Uses a possessive noun such as 'the cat's bowl' when telling or writing who owns something",
      ],
    },
    {
      id: "ccss-writing.1.L.1c",
      title: "Match the verb to one or many",
      description: "I can pick the verb that fits when my sentence is about one or about many.",
      subject: "writing",
      gradeBand: "1",
      frameworkRefs: [{ framework: "CCSS-ELA", code: "L.1.1c" }],
      prerequisites: ["ccss-writing.K.L.1b", "ccss-writing.K.L.1c"],
      subDomain: "sentence-construction",
      universeRefs: ["u.writing.ccss.l-1-1c"],
      evidenceStatements: [
        "Says or selects the matching verb form for singular and plural subjects, such as 'He hops' and 'We hop'",
        "Fixes a sentence in which the naming word and the verb do not match",
      ],
    },
    {
      id: "ccss-writing.1.L.1d",
      title: "Stand in for names with pronouns",
      description: "I can use words like I, me, they, and anyone in place of naming words.",
      subject: "writing",
      gradeBand: "1",
      frameworkRefs: [{ framework: "CCSS-ELA", code: "L.1.1d" }],
      prerequisites: ["ccss-writing.K.L.1b"],
      subDomain: "sentence-construction",
      universeRefs: ["u.writing.ccss.l-1-1d"],
      evidenceStatements: [
        "Replaces a repeated name across a pair of sentences with the right pronoun",
        "Uses personal, possessive, and indefinite pronouns correctly while telling or writing about an experience",
      ],
    },
    {
      id: "ccss-writing.1.L.1e",
      title: "Tell when it happened with your verb",
      description:
        "I can change a verb to show something already happened, is happening now, or will happen.",
      subject: "writing",
      gradeBand: "1",
      frameworkRefs: [{ framework: "CCSS-ELA", code: "L.1.1e" }],
      prerequisites: ["ccss-writing.K.L.1b"],
      subDomain: "sentence-construction",
      universeRefs: ["u.writing.ccss.l-1-1e"],
      evidenceStatements: [
        "Says, signs, or selects the verb form matching a picture sequence of past, present, and future, such as walked, walks, will walk",
        "Uses a past, present, or future verb correctly in their own sentence about a real event",
      ],
    },
    {
      id: "ccss-writing.1.L.1f",
      title: "Add describing words",
      description: "I can use describing words to tell what kind, like the red ball or a loud bell.",
      subject: "writing",
      gradeBand: "1",
      frameworkRefs: [{ framework: "CCSS-ELA", code: "L.1.1f" }],
      prerequisites: ["ccss-writing.K.L.1b"],
      subDomain: "sentence-construction",
      universeRefs: ["u.writing.ccss.l-1-1f"],
      evidenceStatements: [
        "Adds an adjective to a plain sentence to tell size, color, number, or feeling",
        "Chooses the adjective that matches a shown object from a set of describing words",
      ],
    },
    {
      id: "ccss-writing.1.L.1g",
      title: "Join ideas with connecting words",
      description: "I can join two ideas with words like and, but, so, or because.",
      subject: "writing",
      gradeBand: "1",
      frameworkRefs: [{ framework: "CCSS-ELA", code: "L.1.1g" }],
      prerequisites: ["ccss-writing.K.L.1f"],
      subDomain: "sentence-construction",
      universeRefs: ["u.writing.ccss.l-1-1g"],
      evidenceStatements: [
        "Combines two short sentences into one using and, but, or, so, or because",
        "Picks the connecting word that fits the meaning, such as 'because' for a reason",
      ],
    },
    {
      id: "ccss-writing.1.L.1h",
      title: "Pick the little pointer words",
      description: "I can use words like a, an, the, this, and that in front of naming words.",
      subject: "writing",
      gradeBand: "1",
      frameworkRefs: [{ framework: "CCSS-ELA", code: "L.1.1h" }],
      prerequisites: ["ccss-writing.K.L.1b"],
      subDomain: "sentence-construction",
      universeRefs: ["u.writing.ccss.l-1-1h"],
      evidenceStatements: [
        "Chooses a or an correctly before a given word, such as 'an apple' and 'a banana'",
        "Uses this, that, these, or those to point out near and far things while speaking, signing, or writing",
      ],
    },
    {
      id: "ccss-writing.1.L.1i",
      title: "Use position words that tell more",
      description: "I can use words like during, beyond, and toward to tell where and when.",
      subject: "writing",
      gradeBand: "1",
      frameworkRefs: [{ framework: "CCSS-ELA", code: "L.1.1i" }],
      prerequisites: ["ccss-writing.K.L.1e"],
      subDomain: "sentence-construction",
      universeRefs: ["u.writing.ccss.l-1-1i"],
      evidenceStatements: [
        "Acts out or illustrates phrases with less common prepositions such as 'toward the door' or 'during lunch'",
        "Completes a sentence by choosing the preposition that fits the picture or situation",
      ],
    },
    {
      id: "ccss-writing.1.L.1j",
      title: "Build and grow four kinds of sentences",
      description:
        "I can make sentences that tell, ask, command, or exclaim, and stretch them with joining words.",
      subject: "writing",
      gradeBand: "1",
      frameworkRefs: [{ framework: "CCSS-ELA", code: "L.1.1j" }],
      prerequisites: ["ccss-writing.K.L.1f", "ccss-writing.1.L.1g"],
      subDomain: "sentence-construction",
      universeRefs: ["u.writing.ccss.l-1-1j"],
      evidenceStatements: [
        "In response to a prompt, produces a complete telling, asking, commanding, or exclaiming sentence by speech, sign, AAC, or word cards",
        "Expands a simple sentence into a compound sentence with and, but, or so",
      ],
    },
    {
      // Scope remainder of the attested ccss-ela.1.L.1 ("Use complete
      // sentences"): the umbrella entry also requires the grade-1 word-form
      // conventions, which that skill does not teach (scope_conflict in the
      // SME sheet). Both skills list the umbrella entry. The id carries the
      // pilot-locked variant suffix (.word-forms) so it reads as the
      // word-form remainder, not a full-standard 1.L.1 skill, and so the
      // regenerated manifest cannot pair it with ccss-ela.1.L.1 as a
      // second unflagged duplicate-coverage id.
      id: "ccss-writing.1.L.1.word-forms",
      title: "Use grade-one grammar in your own sentences",
      description:
        "I can use the right word forms, like matching verbs and pronouns, when I write and talk.",
      subject: "writing",
      gradeBand: "1",
      frameworkRefs: [{ framework: "CCSS-ELA", code: "L.1.1" }],
      prerequisites: ["ccss-writing.1.L.1c", "ccss-writing.1.L.1e", "ccss-writing.1.L.1j"],
      subDomain: "sentence-construction",
      universeRefs: ["u.writing.ccss.l-1-1"],
      evidenceStatements: [
        "While writing or dictating a few sentences, keeps nouns and verbs matched and verb tenses sensible",
        "Finds and fixes one grammar slip in their own sentence when it is read back",
      ],
    },

    // Sentence construction — L.1.2 lettered parts, then the umbrella.
    {
      id: "ccss-writing.1.L.2a",
      title: "Capitalize names and dates",
      description: "I can put capital letters on people's names and on days and months.",
      subject: "writing",
      gradeBand: "1",
      frameworkRefs: [{ framework: "CCSS-ELA", code: "L.1.2a" }],
      prerequisites: ["ccss-writing.K.L.2a"],
      subDomain: "sentence-construction",
      universeRefs: ["u.writing.ccss.l-1-2a"],
      evidenceStatements: [
        "Corrects a sentence so the names of people, days, and months start with capital letters",
        "Writes or assembles a date with its capital, such as 'Monday, May 4'",
      ],
    },
    {
      id: "ccss-writing.1.L.2b",
      title: "Choose the right stop mark",
      description: "I can end each sentence I write with the mark that fits it.",
      subject: "writing",
      gradeBand: "1",
      frameworkRefs: [{ framework: "CCSS-ELA", code: "L.1.2b" }],
      prerequisites: ["ccss-writing.K.L.2b"],
      subDomain: "sentence-construction",
      universeRefs: ["u.writing.ccss.l-1-2b"],
      evidenceStatements: [
        "Ends their own telling, asking, and exclaiming sentences with the matching end mark",
        "Selects the end mark for sentences read aloud in telling, asking, or excited voices",
      ],
    },
    {
      id: "ccss-writing.1.L.2c",
      title: "Put commas in dates and lists",
      description: "I can use commas when I write a date or list things one after another.",
      subject: "writing",
      gradeBand: "1",
      frameworkRefs: [{ framework: "CCSS-ELA", code: "L.1.2c" }],
      prerequisites: ["ccss-writing.K.L.2b"],
      subDomain: "sentence-construction",
      universeRefs: ["u.writing.ccss.l-1-2c"],
      evidenceStatements: [
        "Writes, types, or places comma tiles correctly in a date and in a list of three single words",
        "Finds the missing comma in a short list sentence and points to, marks, or selects where it goes",
      ],
    },
    {
      id: "ccss-writing.1.L.2d",
      title: "Spell pattern words and tricky words right",
      description: "I can spell words that follow patterns I know, and tricky words like said.",
      subject: "writing",
      gradeBand: "1",
      frameworkRefs: [{ framework: "CCSS-ELA", code: "L.1.2d" }],
      prerequisites: ["ccss-writing.K.L.2d"],
      subDomain: "sentence-construction",
      universeRefs: ["u.writing.ccss.l-1-2d"],
      evidenceStatements: [
        "Spells dictated words that use taught patterns, such as consonant-vowel-consonant words and common word families, by writing, typing, or assembling",
        "Spells common irregular words such as 'said' and 'the' correctly in their own writing",
      ],
    },
    {
      id: "ccss-writing.1.L.2e",
      title: "Spell new words by their sounds",
      description: "I can use sounds and spelling rules I know to write words nobody taught me.",
      subject: "writing",
      gradeBand: "1",
      frameworkRefs: [{ framework: "CCSS-ELA", code: "L.1.2e" }],
      prerequisites: ["ccss-writing.K.L.2d"],
      subDomain: "sentence-construction",
      universeRefs: ["u.writing.ccss.l-1-2e"],
      evidenceStatements: [
        "Writes, types, or assembles an untaught word from letter tiles so that every sound is shown by a sensible letter choice",
        "Reads back their invented spelling, aloud, by sign, or through a speech device, so a listener can recognize the intended word",
      ],
    },
    {
      id: "ccss-writing.1.L.2",
      title: "Follow the writing rules all through a piece",
      description:
        "I can keep my capitals, commas, stop marks, and spelling right in a whole piece of writing.",
      subject: "writing",
      gradeBand: "1",
      frameworkRefs: [{ framework: "CCSS-ELA", code: "L.1.2" }],
      prerequisites: [
        "ccss-writing.1.L.2a",
        "ccss-writing.1.L.2b",
        "ccss-writing.1.L.2c",
        "ccss-writing.1.L.2d",
      ],
      subDomain: "sentence-construction",
      universeRefs: ["u.writing.ccss.l-1-2"],
      evidenceStatements: [
        "In a self-produced piece of a few sentences, handwritten, typed, or assembled, applies capitals for names and sentence starts, end marks, and taught spellings",
        "Checks a draft against a simple rules list and fixes at least one capital, punctuation, or spelling slip by writing, typing, or selecting the correction",
      ],
    },

    // Composing, revising, research — W.1 codes without an existing skill.
    {
      id: "ccss-writing.1.W.1",
      title: "Give your opinion with a reason",
      description: "I can name my topic, say what I think, give a reason why, and finish my piece.",
      subject: "writing",
      gradeBand: "1",
      frameworkRefs: [{ framework: "CCSS-ELA", code: "W.1.1" }],
      prerequisites: [],
      subDomain: "opinion-argument",
      universeRefs: ["u.writing.ccss.w-1-1"],
      evidenceStatements: [
        "Writes, dictates, or assembles an opinion piece that names the topic or book and states what they think",
        "Gives a reason for the opinion and adds a closing word or sentence",
      ],
      // Graph-local entry point: the true prerequisites (W.K.1 opinion
      // skills) live in the attested ccss-writing-k-8 and ccss-ela-k
      // graphs, which this graph cannot reference.
      entryPoint: true,
    },
    {
      id: "ccss-writing.1.W.3",
      title: "Tell a story of what happened next",
      description:
        "I can write about two or more things that happened, in order, with words like first and then.",
      subject: "writing",
      gradeBand: "1",
      frameworkRefs: [{ framework: "CCSS-ELA", code: "W.1.3" }],
      prerequisites: [],
      subDomain: "narrative",
      universeRefs: ["u.writing.ccss.w-1-3"],
      evidenceStatements: [
        "Writes, dictates, or assembles a short narrative that recounts at least two events in the order they happened",
        "Uses time-order words such as first, next, and then, and adds a detail and an ending",
      ],
      // Graph-local entry point: the true prerequisite (W.K.3 narrative
      // skill) lives in the attested ccss-writing-k-8 graph.
      entryPoint: true,
    },
    {
      id: "ccss-writing.1.W.6",
      title: "Make and share writing with digital tools",
      description: "I can use a tablet or computer to write a piece and share it with others.",
      subject: "writing",
      gradeBand: "1",
      frameworkRefs: [{ framework: "CCSS-ELA", code: "W.1.6" }],
      prerequisites: ["ccss-writing.K.W.6", "aivo.writing.1.type-short-words"],
      subDomain: "revision",
      universeRefs: ["u.writing.ccss.w-1-6"],
      evidenceStatements: [
        "Produces a short piece of their own with a digital tool, typing, using speech-to-text, or arranging word tiles, with adult guidance",
        "Publishes the piece with support, such as saving, printing, or posting it to a class space, and shows a classmate",
      ],
    },
    {
      id: "ccss-writing.1.W.7",
      title: "Use books together to make a how-to",
      description: "I can work with others to learn from books and write the steps or facts we found.",
      subject: "writing",
      gradeBand: "1",
      frameworkRefs: [{ framework: "CCSS-ELA", code: "W.1.7" }],
      prerequisites: ["ccss-writing.K.W.7"],
      subDomain: "research",
      universeRefs: ["u.writing.ccss.w-1-7"],
      evidenceStatements: [
        "Contributes a step, fact, or illustration drawn from one of several shared sources to a group piece such as a set of instructions",
        "Tells or shows which book or source their contribution came from",
      ],
    },
    {
      id: "ccss-writing.1.W.8",
      title: "Collect answers and write them down",
      description:
        "I can find the answer to a question in what I remember or in a source, and write it myself.",
      subject: "writing",
      gradeBand: "1",
      frameworkRefs: [{ framework: "CCSS-ELA", code: "W.1.8" }],
      prerequisites: ["ccss-writing.K.W.8"],
      subDomain: "research",
      universeRefs: ["u.writing.ccss.w-1-8"],
      evidenceStatements: [
        "Answers a question with a written, typed, or assembled sentence drawn from their own experience",
        "Locates a fact in a provided source with support and records it in their own words",
      ],
    },
    {
      // Scope remainder of the attested ccss-writing.1.W.5 ("use
      // feedback ... to make my writing better"): W.1.5 also asks the
      // writer to stay focused on a topic, which that feedback-response
      // description does not teach (scope_conflict in the SME sheet).
      // Both skills list the entry.
      id: "ccss-writing.1.W.5.topic-focus",
      title: "Keep your piece about one topic",
      description: "I can check that every part of my piece stays about my one topic.",
      subject: "writing",
      gradeBand: "1",
      frameworkRefs: [{ framework: "CCSS-ELA", code: "W.1.5" }],
      prerequisites: ["ccss-writing.K.W.5"],
      subDomain: "revision",
      universeRefs: ["u.writing.ccss.w-1-5"],
      evidenceStatements: [
        "While revising with support, tells, signs, or shows for each part of the piece whether it is about the topic",
        "Removes or redirects a sentence or drawing that wanders off the topic, with adult or peer support",
      ],
    },

    // ---- Grade 2 ----
    // Handwriting & transcription (Aivo-scope).
    {
      id: "aivo.writing.2.write-dictated-sentences",
      title: "Write a spoken sentence down",
      description:
        "I can listen to a sentence and write it neatly, keeping my letters the same size.",
      subject: "writing",
      gradeBand: "2",
      frameworkRefs: [],
      prerequisites: ["aivo.writing.1.print-letters-memory", "aivo.writing.1.space-between-words"],
      subDomain: "handwriting-transcription",
      universeRefs: ["u.writing.aivo.handwriting-transcription.2.write-dictated-sentences"],
      evidenceStatements: [
        "Writes a dictated sentence legibly with no letter model in view, keeping letter size and word spacing consistent",
        "Where handwriting is not accessible, types or assembles the dictated sentence word by word in order",
      ],
    },
    {
      id: "aivo.writing.2.timed-legible-copy",
      title: "Copy a paragraph and keep it readable",
      description:
        "I can copy a short paragraph from start to finish and keep every word easy to read.",
      subject: "writing",
      gradeBand: "2",
      frameworkRefs: [],
      prerequisites: ["aivo.writing.1.print-letters-memory", "aivo.writing.1.space-between-words"],
      subDomain: "handwriting-transcription",
      universeRefs: ["u.writing.aivo.handwriting-transcription.2.timed-legible-copy"],
      evidenceStatements: [
        "Copies a short paragraph in one sitting so that every word, including the last ones, stays readable, at the learner's own pace",
        "Keeps letter formation steady from the first line to the last instead of trailing off",
      ],
    },
    {
      id: "aivo.writing.2.type-full-sentence",
      title: "Type a whole sentence with both hands",
      description:
        "I can type a full sentence using two hands, with a shift-key capital and an end mark.",
      subject: "writing",
      gradeBand: "2",
      frameworkRefs: [],
      prerequisites: ["aivo.writing.1.type-short-words"],
      subDomain: "handwriting-transcription",
      universeRefs: ["u.writing.aivo.handwriting-transcription.2.type-full-sentence"],
      evidenceStatements: [
        "Types a complete sentence using both hands, holding shift to capitalize the first letter",
        "Finds and presses the correct end-punctuation key for the sentence typed",
      ],
    },

    // Sentence construction — L.2.1 lettered parts, then the umbrella.
    {
      id: "ccss-writing.2.L.1a",
      title: "Use words that name a whole group",
      description: "I can use words like group, team, and flock that name many things at once.",
      subject: "writing",
      gradeBand: "2",
      frameworkRefs: [{ framework: "CCSS-ELA", code: "L.2.1a" }],
      prerequisites: ["ccss-writing.1.L.1b"],
      subDomain: "sentence-construction",
      universeRefs: ["u.writing.ccss.l-2-1a"],
      evidenceStatements: [
        "Uses a collective noun such as group, team, or flock in a sentence about a picture of many members",
        "Matches collective nouns to the sets they name, such as flock to birds",
      ],
    },
    {
      id: "ccss-writing.2.L.1b",
      title: "Use plurals that change their whole word",
      description: "I can use special plurals like feet, children, and mice that do not just add s.",
      subject: "writing",
      gradeBand: "2",
      frameworkRefs: [{ framework: "CCSS-ELA", code: "L.2.1b" }],
      prerequisites: ["ccss-writing.K.L.1c"],
      subDomain: "sentence-construction",
      universeRefs: ["u.writing.ccss.l-2-1b"],
      evidenceStatements: [
        "Gives or selects the irregular plural for nouns such as foot, child, tooth, mouse, and fish",
        "Fixes an over-regularized plural such as 'foots' or 'childs' in a sentence",
      ],
    },
    {
      id: "ccss-writing.2.L.1c",
      title: "Point pronouns back at yourself",
      description: "I can use words like myself and ourselves when the doer gets the action too.",
      subject: "writing",
      gradeBand: "2",
      frameworkRefs: [{ framework: "CCSS-ELA", code: "L.2.1c" }],
      prerequisites: ["ccss-writing.1.L.1d"],
      subDomain: "sentence-construction",
      universeRefs: ["u.writing.ccss.l-2-1c"],
      evidenceStatements: [
        "Completes a sentence with the matching reflexive pronoun, such as 'I made it myself'",
        "Chooses between a personal and a reflexive pronoun for the same slot, such as me versus myself",
      ],
    },
    {
      id: "ccss-writing.2.L.1d",
      title: "Use past-tense verbs that break the rule",
      description: "I can use special past verbs like sat, hid, and told instead of adding -ed.",
      subject: "writing",
      gradeBand: "2",
      frameworkRefs: [{ framework: "CCSS-ELA", code: "L.2.1d" }],
      prerequisites: ["ccss-writing.1.L.1e"],
      subDomain: "sentence-construction",
      universeRefs: ["u.writing.ccss.l-2-1d"],
      evidenceStatements: [
        "Gives or selects the irregular past form of common verbs such as sit, hide, and tell",
        "Fixes an over-regularized past form such as 'sitted' or 'telled' in their own or a shown sentence",
      ],
    },
    {
      id: "ccss-writing.2.L.1e",
      title: "Choose between describing-thing and describing-action words",
      description:
        "I can tell whether to use a word like quick or quickly by checking what it describes.",
      subject: "writing",
      gradeBand: "2",
      frameworkRefs: [{ framework: "CCSS-ELA", code: "L.2.1e" }],
      prerequisites: ["ccss-writing.1.L.1f"],
      subDomain: "sentence-construction",
      universeRefs: ["u.writing.ccss.l-2-1e"],
      evidenceStatements: [
        "Chooses correctly between an adjective and an adverb pair, such as quick and quickly, for a given sentence",
        "Explains or shows which word the chosen describer is telling about",
      ],
    },
    {
      id: "ccss-writing.2.L.1f",
      title: "Reshape sentences without losing the idea",
      description:
        "I can stretch a short sentence, shrink a long one, or move its parts around and keep its meaning.",
      subject: "writing",
      gradeBand: "2",
      frameworkRefs: [{ framework: "CCSS-ELA", code: "L.2.1f" }],
      prerequisites: ["ccss-writing.1.L.1j"],
      subDomain: "sentence-construction",
      universeRefs: ["u.writing.ccss.l-2-1f"],
      evidenceStatements: [
        "Expands a simple sentence by adding describing or where-and-when parts, keeping it complete",
        "Rearranges a given sentence into a new order that still sounds right, such as moving 'yesterday' to the front",
        "Combines two simple sentences into one compound sentence, or splits a compound back into two",
      ],
    },
    {
      id: "ccss-writing.2.L.1",
      title: "Keep your grammar steady as sentences grow",
      description:
        "I can use the special plurals, past verbs, and describers I know while making longer sentences.",
      subject: "writing",
      gradeBand: "2",
      frameworkRefs: [{ framework: "CCSS-ELA", code: "L.2.1" }],
      // Prerequisites close over every letter the evidence exercises:
      // irregular plurals (1b), irregular pasts (1d), describers (1e),
      // sentence reshaping (1f).
      prerequisites: [
        "ccss-writing.2.L.1b",
        "ccss-writing.2.L.1d",
        "ccss-writing.2.L.1e",
        "ccss-writing.2.L.1f",
      ],
      subDomain: "sentence-construction",
      universeRefs: ["u.writing.ccss.l-2-1"],
      evidenceStatements: [
        "Produces expanded or rearranged sentences that keep irregular plurals and past-tense forms correct",
        "Spots and fixes the grammar slip in a sentence that mixes up a describer or an irregular form",
      ],
    },

    // Sentence construction — L.2.2 lettered parts, then the umbrella.
    {
      id: "ccss-writing.2.L.2a",
      title: "Capitalize holidays, products, and places",
      description:
        "I can put capitals on special names like Thanksgiving, Lego, and Texas.",
      subject: "writing",
      gradeBand: "2",
      frameworkRefs: [{ framework: "CCSS-ELA", code: "L.2.2a" }],
      prerequisites: ["ccss-writing.1.L.2a"],
      subDomain: "sentence-construction",
      universeRefs: ["u.writing.ccss.l-2-2a"],
      evidenceStatements: [
        "Corrects sentences so holiday names, product names, and geographic names start with capitals",
        "Sorts words into needs-a-capital and no-capital groups and shows why",
      ],
    },
    {
      id: "ccss-writing.2.L.2b",
      title: "Punctuate a friendly letter's hello and goodbye",
      description: "I can put a comma after the greeting and the closing when I write a letter.",
      subject: "writing",
      gradeBand: "2",
      frameworkRefs: [{ framework: "CCSS-ELA", code: "L.2.2b" }],
      prerequisites: ["ccss-writing.1.L.2c"],
      subDomain: "sentence-construction",
      universeRefs: ["u.writing.ccss.l-2-2b"],
      evidenceStatements: [
        "Writes or assembles a short letter with a comma after the greeting and after the closing",
        "Adds the missing commas to a letter shown without them",
      ],
    },
    {
      id: "ccss-writing.2.L.2c",
      title: "Use apostrophes for short forms and owners",
      description: "I can write words like can't and the dog's bone with the apostrophe in the right place.",
      subject: "writing",
      gradeBand: "2",
      frameworkRefs: [{ framework: "CCSS-ELA", code: "L.2.2c" }],
      prerequisites: ["ccss-writing.1.L.1b"],
      subDomain: "sentence-construction",
      universeRefs: ["u.writing.ccss.l-2-2c"],
      evidenceStatements: [
        "Forms contractions from word pairs such as can not and do not, placing the apostrophe correctly",
        "Writes or selects the possessive form for a single owner, such as 'the dog's bone'",
      ],
    },
    {
      id: "ccss-writing.2.L.2d",
      title: "Borrow a pattern to spell a new word",
      description:
        "I can use a word I can spell, like cage or boy, to spell a new word, like badge or boil.",
      subject: "writing",
      gradeBand: "2",
      frameworkRefs: [{ framework: "CCSS-ELA", code: "L.2.2d" }],
      prerequisites: ["ccss-writing.1.L.2d"],
      subDomain: "sentence-construction",
      universeRefs: ["u.writing.ccss.l-2-2d"],
      evidenceStatements: [
        "Spells a new word by applying the pattern of a known word, such as using boy to spell boil",
        "Names or shows which known word's pattern was borrowed for the new spelling",
      ],
    },
    {
      id: "ccss-writing.2.L.2e",
      title: "Look it up to check your spelling",
      description: "I can use a picture dictionary or word wall to check and fix how a word is spelled.",
      subject: "writing",
      gradeBand: "2",
      frameworkRefs: [{ framework: "CCSS-ELA", code: "L.2.2e" }],
      prerequisites: ["ccss-writing.1.L.2d"],
      subDomain: "sentence-construction",
      universeRefs: ["u.writing.ccss.l-2-2e"],
      evidenceStatements: [
        "Finds a word in a beginning dictionary, word wall, or spelling tool and compares it with their own attempt",
        "Fixes a misspelled word in their draft to match the reference",
      ],
    },
    {
      id: "ccss-writing.2.L.2",
      title: "Edit your piece with grade-two conventions",
      description:
        "I can check my writing for capitals on special names, apostrophes, and letter commas, and fix what I find.",
      subject: "writing",
      gradeBand: "2",
      frameworkRefs: [{ framework: "CCSS-ELA", code: "L.2.2" }],
      prerequisites: ["ccss-writing.2.L.2a", "ccss-writing.2.L.2c", "ccss-writing.2.L.2d"],
      subDomain: "sentence-construction",
      universeRefs: ["u.writing.ccss.l-2-2"],
      evidenceStatements: [
        "Applies capitals for proper names, apostrophes, and taught spelling patterns across their own multi-sentence piece",
        "During an edit pass, marks and fixes at least two convention slips in a provided draft",
      ],
    },

    // Sentence construction — L.2.3 and its lettered part.
    {
      id: "ccss-writing.2.L.3a",
      title: "Hear the difference between formal and casual talk",
      description:
        "I can tell when words sound formal, like 'Hello, everyone,' and when they sound casual, like 'Hey!'",
      subject: "writing",
      gradeBand: "2",
      frameworkRefs: [{ framework: "CCSS-ELA", code: "L.2.3a" }],
      prerequisites: ["ccss-writing.1.L.1j"],
      subDomain: "sentence-construction",
      universeRefs: ["u.writing.ccss.l-2-3a"],
      evidenceStatements: [
        "Sorts spoken or written greetings and sentences into formal and informal groups",
        "Says or selects which version fits a setting, such as a principal's visit versus recess",
      ],
    },
    {
      id: "ccss-writing.2.L.3",
      title: "Match your language to the moment",
      description: "I can choose words that fit who I am talking to and where I am.",
      subject: "writing",
      gradeBand: "2",
      frameworkRefs: [{ framework: "CCSS-ELA", code: "L.2.3" }],
      prerequisites: ["ccss-writing.2.L.3a", "ccss-writing.2.L.1f"],
      subDomain: "sentence-construction",
      universeRefs: ["u.writing.ccss.l-2-3"],
      evidenceStatements: [
        "Rewrites or restates one message two ways, once for a formal audience and once for a friend",
        "Picks the sentence whose language fits a described audience and explains or shows the clue",
      ],
    },

    // Composing, revising, research — W.2 codes without an existing skill.
    {
      id: "ccss-writing.2.W.2",
      title: "Explain a topic with facts and definitions",
      description:
        "I can introduce a topic, teach about it with facts and word meanings, and end with a wrap-up.",
      subject: "writing",
      gradeBand: "2",
      frameworkRefs: [{ framework: "CCSS-ELA", code: "W.2.2" }],
      prerequisites: ["ccss-writing.K.W.2"],
      subDomain: "informative",
      universeRefs: ["u.writing.ccss.w-2-2"],
      evidenceStatements: [
        "Writes, types, or dictates a piece that introduces its topic in an opening sentence",
        "Develops the topic with facts and at least one definition of a topic word",
        "Ends with a concluding sentence or section that returns to the topic",
      ],
    },
    {
      id: "ccss-writing.2.W.5",
      title: "Revise and edit to make writing stronger",
      description:
        "I can work with others to revise my ideas and edit my fixes until my piece is stronger.",
      subject: "writing",
      gradeBand: "2",
      frameworkRefs: [{ framework: "CCSS-ELA", code: "W.2.5" }],
      prerequisites: ["ccss-writing.K.W.5"],
      subDomain: "revision",
      universeRefs: ["u.writing.ccss.w-2-5"],
      evidenceStatements: [
        "Revises a draft after peer or adult feedback, strengthening at least one idea rather than only fixing errors",
        "Edits the same draft for capitals, end marks, and spelling, keeping the piece focused on its topic",
      ],
    },
    {
      id: "ccss-writing.2.W.6",
      title: "Publish your writing for real readers",
      description:
        "I can use digital tools to turn my draft into a finished piece other people can read.",
      subject: "writing",
      gradeBand: "2",
      frameworkRefs: [{ framework: "CCSS-ELA", code: "W.2.6" }],
      prerequisites: ["ccss-writing.1.W.6"],
      subDomain: "revision",
      universeRefs: ["u.writing.ccss.w-2-6"],
      evidenceStatements: [
        "Moves a piece from draft to published form with a digital tool, typing, dictating, or arranging text, with guidance",
        "Works with a classmate on one shared piece, each adding or improving a part",
      ],
    },
    {
      id: "ccss-writing.2.W.7",
      title: "Research together and report what you found",
      description:
        "I can join a group project, like reading books on one topic, and help write our report.",
      subject: "writing",
      gradeBand: "2",
      frameworkRefs: [{ framework: "CCSS-ELA", code: "W.2.7" }],
      prerequisites: ["ccss-writing.1.W.7"],
      subDomain: "research",
      universeRefs: ["u.writing.ccss.w-2-7"],
      evidenceStatements: [
        "Contributes a finding from one of several books or observations to a group report or science record",
        "Records an observation, such as from a class experiment, in words, drawings, or selected labels",
      ],
    },
    {
      id: "ccss-writing.2.W.8",
      title: "Pull facts together to answer a question",
      description:
        "I can answer a question by gathering facts from what I remember and from sources on my own.",
      subject: "writing",
      gradeBand: "2",
      frameworkRefs: [{ framework: "CCSS-ELA", code: "W.2.8" }],
      prerequisites: ["ccss-writing.1.W.8"],
      subDomain: "research",
      universeRefs: ["u.writing.ccss.w-2-8"],
      evidenceStatements: [
        "Gathers facts from a provided source and from their own experience to answer one question, without step-by-step adult prompting",
        "Records the answer in their own written, typed, or assembled sentences",
      ],
    },
    {
      // Scope remainder of the attested ccss-writing.2.W.1 ("opinion
      // piece that uses linking words"): W.2.1 also asks for supporting
      // reasons and a concluding statement, which that description does
      // not teach (scope_conflict in the SME sheet). Both skills list the
      // entry.
      id: "ccss-writing.2.W.1.reasons-closure",
      title: "Back your opinion and land the ending",
      description:
        "I can add reasons that tell why I think what I think, and finish my piece with an ending.",
      subject: "writing",
      gradeBand: "2",
      frameworkRefs: [{ framework: "CCSS-ELA", code: "W.2.1" }],
      prerequisites: ["ccss-writing.1.W.1"],
      subDomain: "opinion-argument",
      universeRefs: ["u.writing.ccss.w-2-1"],
      evidenceStatements: [
        "Adds at least two of their own reasons that tell why they hold the stated opinion, by writing, typing, or dictating",
        "Writes or dictates a concluding sentence that closes the piece instead of stopping after the last reason",
      ],
    },

    // ---- Grade 3 ----
    // Handwriting & transcription (Aivo-scope).
    {
      id: "aivo.writing.3.home-row-typing",
      title: "Type from the home row",
      description:
        "I can rest my fingers on the home row and type those letters without looking down.",
      subject: "writing",
      gradeBand: "3",
      frameworkRefs: [],
      prerequisites: ["aivo.writing.2.type-full-sentence"],
      subDomain: "handwriting-transcription",
      universeRefs: ["u.writing.aivo.handwriting-transcription.3.home-row-typing"],
      evidenceStatements: [
        "Places both hands on the home-row keys and returns to them after reaching for other keys",
        "Types dictated home-row letters and short home-row words while looking at the screen, not the keys, at the learner's own pace",
      ],
    },
    {
      id: "aivo.writing.3.join-cursive-letters",
      title: "Join letters in cursive",
      description: "I can write lowercase cursive letters and connect them into short words.",
      subject: "writing",
      gradeBand: "3",
      frameworkRefs: [],
      prerequisites: ["aivo.writing.1.print-letters-memory"],
      subDomain: "handwriting-transcription",
      universeRefs: ["u.writing.aivo.handwriting-transcription.3.join-cursive-letters"],
      evidenceStatements: [
        "Forms lowercase cursive letters that an adult can name",
        "Joins cursive letters into two-to-five-letter words with connected strokes",
      ],
    },
    {
      id: "aivo.writing.3.legible-full-paragraph",
      title: "Handwrite a paragraph anyone can read",
      description:
        "I can write a whole paragraph by hand that a classmate can read aloud without stopping.",
      subject: "writing",
      gradeBand: "3",
      frameworkRefs: [],
      prerequisites: ["aivo.writing.2.timed-legible-copy", "aivo.writing.2.write-dictated-sentences"],
      subDomain: "handwriting-transcription",
      universeRefs: ["u.writing.aivo.handwriting-transcription.3.legible-full-paragraph"],
      evidenceStatements: [
        "Handwrites an original full paragraph that a peer reads aloud without asking what any word says",
        "Keeps size, spacing, and letter formation consistent through the whole paragraph, at the learner's own pace",
      ],
    },
    {
      id: "aivo.writing.3.use-word-prediction",
      title: "Let word prediction finish your word",
      description:
        "I can type the first letters of a word and pick the word I meant from the suggestion list.",
      subject: "writing",
      gradeBand: "3",
      frameworkRefs: [],
      prerequisites: ["aivo.writing.1.type-short-words"],
      subDomain: "handwriting-transcription",
      universeRefs: ["u.writing.aivo.handwriting-transcription.3.use-word-prediction"],
      evidenceStatements: [
        "Types the opening letters of an intended word on a keyboard or AAC device and scans the prediction list",
        "Selects the intended word from the predictions, or keeps typing when it is not offered",
      ],
    },

    // Sentence construction — L.3.1 lettered parts, then the umbrella.
    {
      id: "ccss-writing.3.L.1a",
      title: "Explain the job each word is doing",
      description:
        "I can name whether a word is a noun, pronoun, verb, adjective, or adverb and tell its job in the sentence.",
      subject: "writing",
      gradeBand: "3",
      frameworkRefs: [{ framework: "CCSS-ELA", code: "L.3.1a" }],
      prerequisites: ["ccss-writing.2.L.1e", "ccss-writing.1.L.1d"],
      subDomain: "sentence-construction",
      universeRefs: ["u.writing.ccss.l-3-1a"],
      evidenceStatements: [
        "Labels the nouns, pronouns, verbs, adjectives, and adverbs in a given sentence",
        "Explains or shows what job a chosen word does in that particular sentence, such as which noun a pronoun stands for",
      ],
    },
    {
      id: "ccss-writing.3.L.1b",
      title: "Pick the right plural, regular or not",
      description:
        "I can form the plural of any noun I know, whether it adds s or changes like child to children.",
      subject: "writing",
      gradeBand: "3",
      frameworkRefs: [{ framework: "CCSS-ELA", code: "L.3.1b" }],
      prerequisites: ["ccss-writing.2.L.1b"],
      subDomain: "sentence-construction",
      universeRefs: ["u.writing.ccss.l-3-1b"],
      evidenceStatements: [
        "Writes or selects correct plurals for a mixed list of regular and irregular nouns",
        "Uses both a regular and an irregular plural correctly inside their own sentences",
      ],
    },
    {
      id: "ccss-writing.3.L.1c",
      title: "Name ideas you cannot touch",
      description: "I can use nouns for ideas and feelings, like childhood, courage, and fun.",
      subject: "writing",
      gradeBand: "3",
      frameworkRefs: [{ framework: "CCSS-ELA", code: "L.3.1c" }],
      prerequisites: ["ccss-writing.1.L.1b"],
      subDomain: "sentence-construction",
      universeRefs: ["u.writing.ccss.l-3-1c"],
      evidenceStatements: [
        "Sorts nouns into things you can touch and ideas you cannot, such as desk versus courage",
        "Uses an abstract noun appropriately in a sentence of their own",
      ],
    },
    {
      id: "ccss-writing.3.L.1d",
      title: "Handle regular and irregular verbs",
      description:
        "I can use the right form of a verb whether it follows the -ed rule or changes, like go and went.",
      subject: "writing",
      gradeBand: "3",
      frameworkRefs: [{ framework: "CCSS-ELA", code: "L.3.1d" }],
      prerequisites: ["ccss-writing.2.L.1d"],
      subDomain: "sentence-construction",
      universeRefs: ["u.writing.ccss.l-3-1d"],
      evidenceStatements: [
        "Supplies the correct form of regular and irregular verbs across a set of sentences",
        "Fixes a wrong verb form, regular or irregular, in a provided or own sentence",
      ],
    },
    {
      id: "ccss-writing.3.L.1e",
      title: "Keep your tense on the timeline",
      description:
        "I can build the simple past, present, and future of a verb and use the one the sentence needs.",
      subject: "writing",
      gradeBand: "3",
      frameworkRefs: [{ framework: "CCSS-ELA", code: "L.3.1e" }],
      prerequisites: ["ccss-writing.1.L.1e", "ccss-writing.3.L.1d"],
      subDomain: "sentence-construction",
      universeRefs: ["u.writing.ccss.l-3-1e"],
      evidenceStatements: [
        "Forms all three simple tenses of a given verb, such as walked, walk, will walk",
        "Chooses the tense that fits time clues in a sentence, such as yesterday or tomorrow",
      ],
    },
    {
      id: "ccss-writing.3.L.1f",
      title: "Make the parts of a sentence agree",
      description:
        "I can make my verb match my subject and my pronoun match the noun it stands for.",
      subject: "writing",
      gradeBand: "3",
      frameworkRefs: [{ framework: "CCSS-ELA", code: "L.3.1f" }],
      prerequisites: ["ccss-writing.1.L.1c", "ccss-writing.1.L.1d"],
      subDomain: "sentence-construction",
      universeRefs: ["u.writing.ccss.l-3-1f"],
      evidenceStatements: [
        "Corrects sentences with subject-verb mismatches and with pronouns that do not match their antecedents",
        "Writes sentences of their own in which verbs agree with subjects and each pronoun clearly matches its noun",
      ],
    },
    {
      id: "ccss-writing.3.L.1g",
      title: "Compare with -er, -est, more, and most",
      description:
        "I can use words like taller, tallest, more carefully, and most carefully to compare things fairly.",
      subject: "writing",
      gradeBand: "3",
      frameworkRefs: [{ framework: "CCSS-ELA", code: "L.3.1g" }],
      prerequisites: ["ccss-writing.2.L.1e"],
      subDomain: "sentence-construction",
      universeRefs: ["u.writing.ccss.l-3-1g"],
      evidenceStatements: [
        "Forms comparative and superlative adjectives and adverbs, choosing between -er/-est and more/most",
        "Picks the right comparing form for two versus three or more things being compared",
      ],
    },
    {
      id: "ccss-writing.3.L.1h",
      title: "Choose joiners that rank your ideas",
      description:
        "I can join ideas as equals with words like and, or make one idea depend on another with words like because and although.",
      subject: "writing",
      gradeBand: "3",
      frameworkRefs: [{ framework: "CCSS-ELA", code: "L.3.1h" }],
      prerequisites: ["ccss-writing.1.L.1g"],
      subDomain: "sentence-construction",
      universeRefs: ["u.writing.ccss.l-3-1h"],
      evidenceStatements: [
        "Joins two ideas with a coordinating conjunction and, separately, with a subordinating conjunction, keeping both sentences grammatical",
        "Chooses the conjunction whose meaning fits, such as although for a surprise and because for a reason",
      ],
    },
    {
      id: "ccss-writing.3.L.1i",
      title: "Write simple, compound, and complex sentences",
      description:
        "I can build a sentence three ways: one idea alone, two equal ideas joined, or one idea leaning on another.",
      subject: "writing",
      gradeBand: "3",
      frameworkRefs: [{ framework: "CCSS-ELA", code: "L.3.1i" }],
      prerequisites: ["ccss-writing.2.L.1f", "ccss-writing.3.L.1h"],
      subDomain: "sentence-construction",
      universeRefs: ["u.writing.ccss.l-3-1i"],
      evidenceStatements: [
        "Produces a simple, a compound, and a complex sentence about the same topic",
        "Identifies which of the three kinds a given sentence is and shows the joining word when there is one",
      ],
    },
    {
      id: "ccss-writing.3.L.1",
      title: "Carry your grammar into every sentence kind",
      description:
        "I can keep agreement, tenses, and word forms correct across simple, compound, and complex sentences.",
      subject: "writing",
      gradeBand: "3",
      frameworkRefs: [{ framework: "CCSS-ELA", code: "L.3.1" }],
      // Prerequisites close over every letter the evidence exercises:
      // verb forms (1d), tenses (1e), agreement (1f), sentence kinds (1i).
      prerequisites: [
        "ccss-writing.3.L.1d",
        "ccss-writing.3.L.1e",
        "ccss-writing.3.L.1f",
        "ccss-writing.3.L.1i",
      ],
      subDomain: "sentence-construction",
      universeRefs: ["u.writing.ccss.l-3-1"],
      evidenceStatements: [
        "Writes a short passage of mixed sentence kinds with subjects, verbs, pronouns, and tenses all consistent",
        "Edits a flawed passage so its agreement and verb forms are correct in every sentence",
      ],
    },

    // Sentence construction — L.3.2 lettered parts, then the umbrella.
    {
      id: "ccss-writing.3.L.2a",
      title: "Capitalize the big words in titles",
      description: "I can write a book or story title with capitals on the words that need them.",
      subject: "writing",
      gradeBand: "3",
      frameworkRefs: [{ framework: "CCSS-ELA", code: "L.3.2a" }],
      prerequisites: ["ccss-writing.2.L.2a"],
      subDomain: "sentence-construction",
      universeRefs: ["u.writing.ccss.l-3-2a"],
      evidenceStatements: [
        "Rewrites or corrects titles so the first word and the important words are capitalized",
        "Explains or shows which little words in a title stay lowercase",
      ],
    },
    {
      id: "ccss-writing.3.L.2b",
      title: "Put commas where addresses need them",
      description: "I can write an address with its commas in the right spots.",
      subject: "writing",
      gradeBand: "3",
      frameworkRefs: [{ framework: "CCSS-ELA", code: "L.3.2b" }],
      prerequisites: ["ccss-writing.2.L.2b"],
      subDomain: "sentence-construction",
      universeRefs: ["u.writing.ccss.l-3-2b"],
      evidenceStatements: [
        "Writes or assembles an address with a comma between city and state",
        "Adds the missing commas to addresses inside sentences",
      ],
    },
    {
      id: "ccss-writing.3.L.2c",
      title: "Punctuate what characters say",
      description:
        "I can wrap a speaker's exact words in quotation marks and set them off with a comma.",
      subject: "writing",
      gradeBand: "3",
      frameworkRefs: [{ framework: "CCSS-ELA", code: "L.3.2c" }],
      prerequisites: ["ccss-writing.2.L.2b"],
      subDomain: "sentence-construction",
      universeRefs: ["u.writing.ccss.l-3-2c"],
      evidenceStatements: [
        "Punctuates a line of dialogue with opening and closing quotation marks and the comma that sets off the speaker tag",
        "Finds and fixes dialogue whose quotation marks or comma are missing or misplaced",
      ],
    },
    {
      id: "ccss-writing.3.L.2d",
      title: "Show who owns it, one or many",
      description:
        "I can write possessives for one owner and for many owners, like the girl's coat and the girls' coats.",
      subject: "writing",
      gradeBand: "3",
      frameworkRefs: [{ framework: "CCSS-ELA", code: "L.3.2d" }],
      prerequisites: ["ccss-writing.2.L.2c"],
      subDomain: "sentence-construction",
      universeRefs: ["u.writing.ccss.l-3-2d"],
      evidenceStatements: [
        "Forms singular and plural possessives, placing the apostrophe before or after the s correctly",
        "Chooses between a plain plural and a possessive for a sentence, such as dogs versus dog's",
      ],
    },
    {
      id: "ccss-writing.3.L.2e",
      title: "Spell studied words and add endings cleanly",
      description:
        "I can spell the words we studied and add endings the right way, like sitting, smiled, and cries.",
      subject: "writing",
      gradeBand: "3",
      frameworkRefs: [{ framework: "CCSS-ELA", code: "L.3.2e" }],
      prerequisites: ["ccss-writing.2.L.2d"],
      subDomain: "sentence-construction",
      universeRefs: ["u.writing.ccss.l-3-2e"],
      evidenceStatements: [
        "Spells high-frequency and studied words correctly in their own writing",
        "Adds suffixes to base words using the doubling, drop-e, and y-to-i rules, as in sitting, smiled, and cries",
      ],
    },
    {
      id: "ccss-writing.3.L.2f",
      title: "Use what words share to spell them",
      description:
        "I can spell new words by using word families, syllable patterns, and meaningful word parts.",
      subject: "writing",
      gradeBand: "3",
      frameworkRefs: [{ framework: "CCSS-ELA", code: "L.3.2f" }],
      prerequisites: ["ccss-writing.2.L.2d"],
      subDomain: "sentence-construction",
      universeRefs: ["u.writing.ccss.l-3-2f"],
      evidenceStatements: [
        "Spells unfamiliar words by applying word families, position-based spellings, and syllable patterns",
        "Uses a known word part, such as a base word or ending, to spell a related word",
      ],
    },
    {
      id: "ccss-writing.3.L.2g",
      title: "Make references settle your spelling doubts",
      description:
        "I can notice when a spelling looks wrong and settle it with a dictionary or spelling tool.",
      subject: "writing",
      gradeBand: "3",
      frameworkRefs: [{ framework: "CCSS-ELA", code: "L.3.2g" }],
      prerequisites: ["ccss-writing.2.L.2e"],
      subDomain: "sentence-construction",
      universeRefs: ["u.writing.ccss.l-3-2g"],
      evidenceStatements: [
        "Flags words in their own draft that may be misspelled before checking",
        "Uses alphabetical order and guide words, or a digital spelling tool, to confirm or fix each flagged word",
      ],
    },
    {
      id: "ccss-writing.3.L.2",
      title: "Proofread with grade-three conventions",
      description:
        "I can proofread a piece for title capitals, dialogue marks, possessives, and ending rules, and fix them all.",
      subject: "writing",
      gradeBand: "3",
      frameworkRefs: [{ framework: "CCSS-ELA", code: "L.3.2" }],
      // Prerequisites close over every letter the evidence exercises:
      // title capitals (2a), dialogue punctuation (2c), possessives (2d),
      // suffix spelling (2e).
      prerequisites: [
        "ccss-writing.3.L.2a",
        "ccss-writing.3.L.2c",
        "ccss-writing.3.L.2d",
        "ccss-writing.3.L.2e",
      ],
      subDomain: "sentence-construction",
      universeRefs: ["u.writing.ccss.l-3-2"],
      evidenceStatements: [
        "Applies title capitals, dialogue punctuation, possessives, and suffix spelling rules across one piece of their own",
        "Completes a proofreading pass on a provided draft, finding and fixing most planted convention errors",
      ],
    },

    // Sentence construction — L.3.3 and its lettered parts.
    {
      id: "ccss-writing.3.L.3a",
      title: "Choose words for the feeling they give",
      description:
        "I can pick between words like walked, marched, and tiptoed for the exact effect I want.",
      subject: "writing",
      gradeBand: "3",
      frameworkRefs: [{ framework: "CCSS-ELA", code: "L.3.3a" }],
      prerequisites: ["ccss-writing.2.L.3a"],
      subDomain: "sentence-construction",
      universeRefs: ["u.writing.ccss.l-3-3a"],
      evidenceStatements: [
        "Replaces a plain word in a sentence with a more vivid choice and tells or shows how the effect changed",
        "Selects from word options the one that creates a stated effect, such as sounding spooky or gentle",
      ],
    },
    {
      id: "ccss-writing.3.L.3b",
      title: "Notice how talk and writing differ",
      description:
        "I can spot things we say out loud, like gonna, that change when we write them down.",
      subject: "writing",
      gradeBand: "3",
      frameworkRefs: [{ framework: "CCSS-ELA", code: "L.3.3b" }],
      prerequisites: ["ccss-writing.2.L.3a"],
      subDomain: "sentence-construction",
      universeRefs: ["u.writing.ccss.l-3-3b"],
      evidenceStatements: [
        "Converts casual spoken phrasing such as 'gonna' or 'wanna' into its written standard form",
        "Sorts examples into sounds-like-talk and reads-like-writing groups and shows a difference between them",
      ],
    },
    {
      id: "ccss-writing.3.L.3",
      title: "Steer your language choices on purpose",
      description:
        "I can use what I know about words and their effects whenever I write, speak, read, or listen.",
      subject: "writing",
      gradeBand: "3",
      frameworkRefs: [{ framework: "CCSS-ELA", code: "L.3.3" }],
      prerequisites: ["ccss-writing.3.L.3a", "ccss-writing.3.L.3b"],
      subDomain: "sentence-construction",
      universeRefs: ["u.writing.ccss.l-3-3"],
      evidenceStatements: [
        "Revises a few sentences of their own, improving one word choice for effect and one spoken-style phrase for writing",
        "Explains or shows why the revised version fits its audience and purpose better",
      ],
    },

    // Opinion writing — W.3.1 and its lettered parts.
    {
      id: "ccss-writing.3.W.1a",
      title: "Open an opinion piece with a plan",
      description:
        "I can start by naming my topic, saying my opinion, and showing the order my reasons will come in.",
      subject: "writing",
      gradeBand: "3",
      frameworkRefs: [{ framework: "CCSS-ELA", code: "W.3.1a" }],
      prerequisites: ["ccss-writing.1.W.1"],
      subDomain: "opinion-argument",
      universeRefs: ["u.writing.ccss.w-3-1a"],
      evidenceStatements: [
        "Writes an opening that names the topic or text and states a clear opinion about it",
        "Lays out an organizational plan, such as listing the reasons in the order the piece will give them",
      ],
    },
    {
      id: "ccss-writing.3.W.1b",
      title: "Back your opinion with reasons",
      description: "I can give reasons that truly support my opinion, not just repeat it.",
      subject: "writing",
      gradeBand: "3",
      frameworkRefs: [{ framework: "CCSS-ELA", code: "W.3.1b" }],
      prerequisites: ["ccss-writing.3.W.1a"],
      subDomain: "opinion-argument",
      universeRefs: ["u.writing.ccss.w-3-1b"],
      evidenceStatements: [
        "Supplies at least two distinct reasons that support the stated opinion",
        "Sorts reason candidates into supports-my-opinion and does-not groups before drafting",
      ],
    },
    {
      id: "ccss-writing.3.W.1c",
      title: "Link opinion and reasons with signal words",
      description:
        "When I give a reason, I can put a signal word in front of it so readers see how it backs my opinion.",
      subject: "writing",
      gradeBand: "3",
      frameworkRefs: [{ framework: "CCSS-ELA", code: "W.3.1c" }],
      prerequisites: ["ccss-writing.3.W.1b"],
      subDomain: "opinion-argument",
      universeRefs: ["u.writing.ccss.w-3-1c"],
      evidenceStatements: [
        "Uses linking words and phrases such as because, therefore, since, and for example to join opinion and reasons",
        "Inserts the linking word that fits the logic of a given opinion-reason pair",
      ],
    },
    {
      id: "ccss-writing.3.W.1d",
      title: "Land your opinion piece at the end",
      description: "I can finish my opinion piece with an ending that wraps up what I argued.",
      subject: "writing",
      gradeBand: "3",
      frameworkRefs: [{ framework: "CCSS-ELA", code: "W.3.1d" }],
      prerequisites: ["ccss-writing.3.W.1a"],
      subDomain: "opinion-argument",
      universeRefs: ["u.writing.ccss.w-3-1d"],
      evidenceStatements: [
        "Writes a concluding statement or section that follows from the opinion and reasons given",
        "Picks the stronger of two endings for an opinion piece and shows why it wraps up the argument",
      ],
    },
    {
      id: "ccss-writing.3.W.1",
      title: "Argue your point of view in one whole piece",
      description:
        "I can put an opening, reasons, linking words, and an ending together into one opinion piece.",
      subject: "writing",
      gradeBand: "3",
      frameworkRefs: [{ framework: "CCSS-ELA", code: "W.3.1" }],
      prerequisites: [
        "ccss-writing.3.W.1a",
        "ccss-writing.3.W.1b",
        "ccss-writing.3.W.1c",
        "ccss-writing.3.W.1d",
      ],
      subDomain: "opinion-argument",
      universeRefs: ["u.writing.ccss.w-3-1"],
      evidenceStatements: [
        "Produces a complete opinion piece about a topic or text with introduction, supported reasons, linking words, and conclusion",
        "Keeps every paragraph of the piece working for the same point of view",
      ],
    },

    // Informative writing — W.3.2 and its lettered parts.
    {
      id: "ccss-writing.3.W.2a",
      title: "Set up your topic and group what belongs together",
      description:
        "I can introduce my topic, put related facts in the same part, and add a picture when it helps.",
      subject: "writing",
      gradeBand: "3",
      frameworkRefs: [{ framework: "CCSS-ELA", code: "W.3.2a" }],
      prerequisites: ["ccss-writing.2.W.2"],
      subDomain: "informative",
      universeRefs: ["u.writing.ccss.w-3-2a"],
      evidenceStatements: [
        "Introduces a topic and arranges gathered facts so related ones sit together in the same section",
        "Adds an illustration, diagram, or selected image where it aids the reader's understanding",
      ],
    },
    {
      id: "ccss-writing.3.W.2b",
      title: "Grow your topic with facts and definitions",
      description:
        "I can fill out each part of my piece with facts, meanings of key words, and details.",
      subject: "writing",
      gradeBand: "3",
      frameworkRefs: [{ framework: "CCSS-ELA", code: "W.3.2b" }],
      prerequisites: ["ccss-writing.3.W.2a"],
      subDomain: "informative",
      universeRefs: ["u.writing.ccss.w-3-2b"],
      evidenceStatements: [
        "Develops each section with facts, a definition of a key term, and supporting details",
        "Distinguishes a fact that develops the topic from a detail that wanders off it",
      ],
    },
    {
      id: "ccss-writing.3.W.2c",
      title: "Tie your facts together with connectors",
      description:
        "I can join the ideas inside a section with words like also, another, and but.",
      subject: "writing",
      gradeBand: "3",
      frameworkRefs: [{ framework: "CCSS-ELA", code: "W.3.2c" }],
      prerequisites: ["ccss-writing.3.W.2b"],
      subDomain: "informative",
      universeRefs: ["u.writing.ccss.w-3-2c"],
      evidenceStatements: [
        "Connects ideas within a section using linking words such as also, another, and, more, and but",
        "Chooses the connector that shows the right relation, such as but for a contrast",
      ],
    },
    {
      id: "ccss-writing.3.W.2d",
      title: "Close out what you taught",
      description: "I can end my informative piece by pulling its information together.",
      subject: "writing",
      gradeBand: "3",
      frameworkRefs: [{ framework: "CCSS-ELA", code: "W.3.2d" }],
      prerequisites: ["ccss-writing.3.W.2a"],
      subDomain: "informative",
      universeRefs: ["u.writing.ccss.w-3-2d"],
      evidenceStatements: [
        "Writes a concluding statement or section that gathers up what the piece explained",
        "Improves a weak ending so it reflects the piece's information instead of stopping short",
      ],
    },
    {
      id: "ccss-writing.3.W.2",
      title: "Examine a topic and teach it clearly",
      description:
        "I can turn what I learned about a topic into a start-to-finish piece that teaches it to someone else.",
      subject: "writing",
      gradeBand: "3",
      frameworkRefs: [{ framework: "CCSS-ELA", code: "W.3.2" }],
      prerequisites: [
        "ccss-writing.3.W.2a",
        "ccss-writing.3.W.2b",
        "ccss-writing.3.W.2c",
        "ccss-writing.3.W.2d",
      ],
      subDomain: "informative",
      universeRefs: ["u.writing.ccss.w-3-2"],
      evidenceStatements: [
        "Produces a complete informative piece with an introduction, grouped and developed sections, connectors, and a conclusion",
        "Keeps the piece's information accurate and on topic from start to finish",
      ],
    },

    // Narrative writing — W.3.3 and its lettered parts.
    {
      id: "ccss-writing.3.W.3a",
      title: "Launch a story and line up its events",
      description:
        "I can open a story by setting the scene, bringing in who tells it or who is in it, and ordering what happens.",
      subject: "writing",
      gradeBand: "3",
      frameworkRefs: [{ framework: "CCSS-ELA", code: "W.3.3a" }],
      prerequisites: ["ccss-writing.1.W.3"],
      subDomain: "narrative",
      universeRefs: ["u.writing.ccss.w-3-3a"],
      evidenceStatements: [
        "Writes a story opening that establishes a situation and introduces a narrator or characters",
        "Sequences story events, drafted or on cards, into an order that unfolds naturally",
      ],
    },
    {
      id: "ccss-writing.3.W.3b",
      title: "Bring story moments alive",
      description:
        "I can use talk between characters and details of actions, thoughts, and feelings to show what happens.",
      subject: "writing",
      gradeBand: "3",
      frameworkRefs: [{ framework: "CCSS-ELA", code: "W.3.3b" }],
      prerequisites: ["ccss-writing.3.W.3a", "ccss-writing.3.L.2c"],
      subDomain: "narrative",
      universeRefs: ["u.writing.ccss.w-3-3b"],
      evidenceStatements: [
        "Develops an event with a line of dialogue and with described actions, thoughts, or feelings",
        "Shows a character's response to a situation through what the character says or does",
      ],
    },
    {
      id: "ccss-writing.3.W.3c",
      title: "Mark time as your story moves",
      description:
        "I can use words and phrases like after lunch and the next morning to show when things happen.",
      subject: "writing",
      gradeBand: "3",
      frameworkRefs: [{ framework: "CCSS-ELA", code: "W.3.3c" }],
      prerequisites: ["ccss-writing.3.W.3a"],
      subDomain: "narrative",
      universeRefs: ["u.writing.ccss.w-3-3c"],
      evidenceStatements: [
        "Signals event order in a draft with temporal words and phrases beyond first-next-then, such as later that day",
        "Places given time phrases into a scrambled story so its order becomes clear",
      ],
    },
    {
      id: "ccss-writing.3.W.3d",
      title: "Give your story a real ending",
      description: "I can close my story with an ending that feels finished, not just stopped.",
      subject: "writing",
      gradeBand: "3",
      frameworkRefs: [{ framework: "CCSS-ELA", code: "W.3.3d" }],
      prerequisites: ["ccss-writing.3.W.3a"],
      subDomain: "narrative",
      universeRefs: ["u.writing.ccss.w-3-3d"],
      evidenceStatements: [
        "Writes a closing for their narrative that resolves or wraps up the events",
        "Chooses the ending that provides a sense of closure from options and shows why",
      ],
    },
    {
      id: "ccss-writing.3.W.3",
      title: "Craft a whole story, real or imagined",
      description:
        "I can write a full story with a set-up, lively events, time signals, and a close.",
      subject: "writing",
      gradeBand: "3",
      frameworkRefs: [{ framework: "CCSS-ELA", code: "W.3.3" }],
      prerequisites: [
        "ccss-writing.3.W.3a",
        "ccss-writing.3.W.3b",
        "ccss-writing.3.W.3c",
        "ccss-writing.3.W.3d",
      ],
      subDomain: "narrative",
      universeRefs: ["u.writing.ccss.w-3-3"],
      evidenceStatements: [
        "Produces a complete real or imagined narrative using description, dialogue, clear event order, and an ending",
        "Keeps narrator, characters, and timeline consistent through the whole story",
      ],
    },

    // Revision, technology, routine writing — W.3 codes.
    {
      id: "ccss-writing.3.W.5",
      title: "Run your own plan-revise-edit cycle",
      description:
        "I can plan a piece before drafting, revise it with feedback, and edit it until it is ready.",
      subject: "writing",
      gradeBand: "3",
      frameworkRefs: [{ framework: "CCSS-ELA", code: "W.3.5" }],
      prerequisites: ["ccss-writing.2.W.5"],
      subDomain: "revision",
      universeRefs: ["u.writing.ccss.w-3-5"],
      evidenceStatements: [
        "Plans a piece with a brainstorm, list, or graphic organizer before drafting",
        "Revises the draft using peer or adult guidance, then edits it for conventions in a separate pass",
      ],
    },
    {
      id: "ccss-writing.3.W.6",
      title: "Compose on a keyboard and share online",
      description:
        "I can use keyboarding and class tools to write a piece, publish it, and work with others on it.",
      subject: "writing",
      gradeBand: "3",
      frameworkRefs: [{ framework: "CCSS-ELA", code: "W.3.6" }],
      prerequisites: ["ccss-writing.2.W.6", "aivo.writing.3.home-row-typing"],
      subDomain: "revision",
      universeRefs: ["u.writing.ccss.w-3-6"],
      evidenceStatements: [
        "Drafts a piece using keyboarding or an accessible input method with adult guidance",
        "Publishes the piece with a class tool and interacts with others on it, such as adding to a shared document",
      ],
    },
    {
      id: "ccss-writing.3.W.7",
      title: "Run a short research project",
      description: "I can investigate a topic through a short project that builds what I know.",
      subject: "writing",
      gradeBand: "3",
      frameworkRefs: [{ framework: "CCSS-ELA", code: "W.3.7" }],
      prerequisites: ["ccss-writing.2.W.7"],
      subDomain: "research",
      universeRefs: ["u.writing.ccss.w-3-7"],
      evidenceStatements: [
        "Carries out a short research project on a topic, moving from question to gathered information to a written product",
        "Shows one thing they know now about the topic that they did not know before the project",
      ],
    },
    {
      id: "ccss-writing.3.W.8",
      title: "Take notes and sort your evidence",
      description:
        "I can gather facts from sources and my own experience, jot brief notes, and file them into categories.",
      subject: "writing",
      gradeBand: "3",
      frameworkRefs: [{ framework: "CCSS-ELA", code: "W.3.8" }],
      prerequisites: ["ccss-writing.2.W.8"],
      subDomain: "research",
      universeRefs: ["u.writing.ccss.w-3-8"],
      evidenceStatements: [
        "Takes brief notes in their own words from print or digital sources and from recalled experience",
        "Sorts the notes into provided categories, placing each piece of evidence where it belongs",
      ],
    },
    {
      id: "ccss-writing.3.W.10",
      title: "Write often, for long hauls and quick takes",
      description:
        "I can write across long projects with time to revise and in single sittings, for different purposes and readers.",
      subject: "writing",
      gradeBand: "3",
      frameworkRefs: [{ framework: "CCSS-ELA", code: "W.3.10" }],
      prerequisites: ["ccss-writing.3.W.1", "ccss-writing.3.W.2", "ccss-writing.3.W.3"],
      subDomain: "revision",
      universeRefs: ["u.writing.ccss.w-3-10"],
      evidenceStatements: [
        "Sustains one piece across multiple sessions that include research, reflection, or revision",
        "Completes a short single-sitting piece for a stated task, purpose, and audience, at the learner's own pace",
      ],
    },

    // ---- Grade 4 ----
    // Handwriting & transcription (Aivo-scope).
    {
      id: "aivo.writing.4.choose-writing-tool",
      title: "Match the writing tool to the job",
      description:
        "I can decide whether handwriting, a keyboard, or my AAC device fits a task, and say why.",
      subject: "writing",
      gradeBand: "4",
      frameworkRefs: [],
      prerequisites: ["aivo.writing.3.legible-full-paragraph", "aivo.writing.3.home-row-typing"],
      subDomain: "handwriting-transcription",
      universeRefs: ["u.writing.aivo.handwriting-transcription.4.choose-writing-tool"],
      evidenceStatements: [
        "Given a writing task such as a quick label, a long draft, or a shared document, picks handwriting, keyboard, or AAC and carries the task out with it",
        "Explains or shows a reason the chosen tool fits, such as speed, comfort, neatness, or sharing needs",
      ],
    },
    {
      id: "aivo.writing.4.joined-cursive-sentences",
      title: "Write sentences in joined cursive",
      description:
        "I can write whole sentences in connected cursive, capitals included, steadily enough for note copying.",
      subject: "writing",
      gradeBand: "4",
      frameworkRefs: [],
      prerequisites: ["aivo.writing.3.join-cursive-letters"],
      subDomain: "handwriting-transcription",
      universeRefs: ["u.writing.aivo.handwriting-transcription.4.joined-cursive-sentences"],
      evidenceStatements: [
        "Writes full sentences in joined cursive, including cursive capitals, that stay legible",
        "Copies a set of board or screen notes in cursive completely and readably, at the learner's own working pace",
      ],
    },
    {
      id: "aivo.writing.4.sustained-typing",
      title: "Keep typing with your eyes on the text",
      description:
        "I can type steadily through a long stretch while watching the screen or source, not my fingers.",
      subject: "writing",
      gradeBand: "4",
      frameworkRefs: [],
      prerequisites: ["aivo.writing.3.home-row-typing"],
      subDomain: "handwriting-transcription",
      universeRefs: ["u.writing.aivo.handwriting-transcription.4.sustained-typing"],
      evidenceStatements: [
        "Sustains typing through an extended stretch of around ten minutes, with breaks as an access need allows",
        "Keeps eyes mostly on the screen or the source text rather than the keys while typing",
      ],
    },

    // Sentence construction — L.4.1 lettered parts, then the umbrella.
    {
      id: "ccss-writing.4.L.1a",
      title: "Point back with who, which, and where",
      description:
        "I can use words like who, which, that, where, and when to add information about a noun.",
      subject: "writing",
      gradeBand: "4",
      frameworkRefs: [{ framework: "CCSS-ELA", code: "L.4.1a" }],
      prerequisites: ["ccss-writing.3.L.1i"],
      subDomain: "sentence-construction",
      universeRefs: ["u.writing.ccss.l-4-1a"],
      evidenceStatements: [
        "Combines two sentences by turning one into a clause with a relative pronoun such as who, whose, which, or that",
        "Chooses between relative pronouns and relative adverbs, such as which versus where, for a given sentence",
      ],
    },
    {
      id: "ccss-writing.4.L.1b",
      title: "Show ongoing action with -ing tenses",
      description:
        "I can use forms like was walking, am walking, and will be walking to show action in progress.",
      subject: "writing",
      gradeBand: "4",
      frameworkRefs: [{ framework: "CCSS-ELA", code: "L.4.1b" }],
      prerequisites: ["ccss-writing.3.L.1e"],
      subDomain: "sentence-construction",
      universeRefs: ["u.writing.ccss.l-4-1b"],
      evidenceStatements: [
        "Forms the past, present, and future progressive of a given verb",
        "Chooses between a simple and a progressive tense to match whether an action was ongoing, such as 'I was reading when you called'",
      ],
    },
    {
      id: "ccss-writing.4.L.1c",
      title: "Signal possibility and necessity with helpers",
      description:
        "I can use helper words like can, may, and must to show how sure, allowed, or required something is.",
      subject: "writing",
      gradeBand: "4",
      frameworkRefs: [{ framework: "CCSS-ELA", code: "L.4.1c" }],
      prerequisites: ["ccss-writing.3.L.1e"],
      subDomain: "sentence-construction",
      universeRefs: ["u.writing.ccss.l-4-1c"],
      evidenceStatements: [
        "Completes sentences with the modal that fits the situation, such as must for a rule and may for permission",
        "Rewrites a sentence with a different modal and tells or shows how the meaning changed",
      ],
    },
    {
      id: "ccss-writing.4.L.1d",
      title: "Put describing words in their natural order",
      description:
        "I can order adjectives the way English expects, like a small red bag, not a red small bag.",
      subject: "writing",
      gradeBand: "4",
      frameworkRefs: [{ framework: "CCSS-ELA", code: "L.4.1d" }],
      prerequisites: ["ccss-writing.2.L.1e"],
      subDomain: "sentence-construction",
      universeRefs: ["u.writing.ccss.l-4-1d"],
      evidenceStatements: [
        "Arranges two or three given adjectives before a noun in conventional order",
        "Picks the phrase that sounds natural from ordered and scrambled versions and uses it in a sentence",
      ],
    },
    {
      id: "ccss-writing.4.L.1e",
      title: "Build phrases that start with a preposition",
      description:
        "I can add phrases like under the old bridge to say where, when, or how something happens.",
      subject: "writing",
      gradeBand: "4",
      frameworkRefs: [{ framework: "CCSS-ELA", code: "L.4.1e" }],
      prerequisites: ["ccss-writing.1.L.1i"],
      subDomain: "sentence-construction",
      universeRefs: ["u.writing.ccss.l-4-1e"],
      evidenceStatements: [
        "Expands a bare sentence with a prepositional phrase telling where, when, or how",
        "Identifies the prepositional phrases in a sentence and what each one tells the reader",
      ],
    },
    {
      id: "ccss-writing.4.L.1f",
      title: "Hunt down fragments and run-ons",
      description:
        "I can spot a piece of a sentence or two sentences stuck together, and fix either one.",
      subject: "writing",
      gradeBand: "4",
      frameworkRefs: [{ framework: "CCSS-ELA", code: "L.4.1f" }],
      prerequisites: ["ccss-writing.3.L.1i"],
      subDomain: "sentence-construction",
      universeRefs: ["u.writing.ccss.l-4-1f"],
      evidenceStatements: [
        "Sorts items into complete sentences, fragments, and run-ons",
        "Repairs a fragment by adding what is missing and a run-on by splitting or properly joining it",
      ],
    },
    {
      id: "ccss-writing.4.L.1g",
      title: "Keep look-alike words straight",
      description:
        "I can choose correctly between words like to, too, and two, or there, their, and they're.",
      subject: "writing",
      gradeBand: "4",
      frameworkRefs: [{ framework: "CCSS-ELA", code: "L.4.1g" }],
      prerequisites: ["ccss-writing.3.L.2e"],
      subDomain: "sentence-construction",
      universeRefs: ["u.writing.ccss.l-4-1g"],
      evidenceStatements: [
        "Selects the correct homophone for each blank in sentences using sets such as to/too/two and there/their/they're",
        "Finds and fixes a misused look-alike word in their own draft",
      ],
    },
    {
      id: "ccss-writing.4.L.1",
      title: "Write with grade-four grammar working together",
      description:
        "I can use progressive tenses, helper verbs, and full sentences correctly in one piece of writing.",
      subject: "writing",
      gradeBand: "4",
      frameworkRefs: [{ framework: "CCSS-ELA", code: "L.4.1" }],
      // Prerequisites close over every letter the evidence exercises:
      // relative clauses (1a), progressives (1b), modals (1c),
      // fragments/run-ons (1f).
      prerequisites: [
        "ccss-writing.4.L.1a",
        "ccss-writing.4.L.1b",
        "ccss-writing.4.L.1c",
        "ccss-writing.4.L.1f",
      ],
      subDomain: "sentence-construction",
      universeRefs: ["u.writing.ccss.l-4-1"],
      evidenceStatements: [
        "Produces a paragraph free of fragments and run-ons that uses at least one progressive tense and one modal correctly",
        "Edits a flawed paragraph for relative clauses, tense, and sentence completeness together",
      ],
    },

    // Sentence construction — L.4.2 lettered parts, then the umbrella.
    {
      id: "ccss-writing.4.L.2a",
      title: "Apply every capital rule you know",
      description:
        "I can capitalize correctly across a whole piece: sentence starts, names, titles, and more.",
      subject: "writing",
      gradeBand: "4",
      frameworkRefs: [{ framework: "CCSS-ELA", code: "L.4.2a" }],
      prerequisites: ["ccss-writing.3.L.2a"],
      subDomain: "sentence-construction",
      universeRefs: ["u.writing.ccss.l-4-2a"],
      evidenceStatements: [
        "Applies capitalization rules together across one passage, covering sentence openers, proper nouns, and titles",
        "Justifies or shows the rule behind each capital fixed in an editing pass",
      ],
    },
    {
      id: "ccss-writing.4.L.2b",
      title: "Quote speech and sources exactly",
      description:
        "I can use quotation marks and commas both for what someone says and for words I take from a text.",
      subject: "writing",
      gradeBand: "4",
      frameworkRefs: [{ framework: "CCSS-ELA", code: "L.4.2b" }],
      prerequisites: ["ccss-writing.3.L.2c"],
      subDomain: "sentence-construction",
      universeRefs: ["u.writing.ccss.l-4-2b"],
      evidenceStatements: [
        "Punctuates direct speech and a quotation copied from a text, with quotation marks and the comma placed correctly",
        "Distinguishes a direct quotation that needs marks from a reworded paraphrase that does not",
      ],
    },
    {
      id: "ccss-writing.4.L.2c",
      title: "Put the comma before your joiner",
      description:
        "I can place a comma before and, but, or so when they join two complete thoughts.",
      subject: "writing",
      gradeBand: "4",
      frameworkRefs: [{ framework: "CCSS-ELA", code: "L.4.2c" }],
      prerequisites: ["ccss-writing.3.L.1h"],
      subDomain: "sentence-construction",
      universeRefs: ["u.writing.ccss.l-4-2c"],
      evidenceStatements: [
        "Adds the comma before the coordinating conjunction in compound sentences",
        "Tells apart a compound sentence that needs the comma from a simple sentence with a compound verb that does not",
      ],
    },
    {
      id: "ccss-writing.4.L.2d",
      title: "Spell grade-level words, checking when unsure",
      description:
        "I can spell the words fourth graders use, and check a reference the moment one looks off.",
      subject: "writing",
      gradeBand: "4",
      frameworkRefs: [{ framework: "CCSS-ELA", code: "L.4.2d" }],
      prerequisites: ["ccss-writing.3.L.2e", "ccss-writing.3.L.2g"],
      subDomain: "sentence-construction",
      universeRefs: ["u.writing.ccss.l-4-2d"],
      evidenceStatements: [
        "Spells grade-appropriate words correctly in independent writing",
        "Consults a dictionary or spelling tool to verify or correct doubtful words as needed, without prompting",
      ],
    },
    {
      id: "ccss-writing.4.L.2",
      title: "Edit for grade-four mechanics end to end",
      description:
        "I can carry capitals, quotation marks, compound commas, and spelling checks through a full edit.",
      subject: "writing",
      gradeBand: "4",
      frameworkRefs: [{ framework: "CCSS-ELA", code: "L.4.2" }],
      prerequisites: [
        "ccss-writing.4.L.2a",
        "ccss-writing.4.L.2b",
        "ccss-writing.4.L.2c",
        "ccss-writing.4.L.2d",
      ],
      subDomain: "sentence-construction",
      universeRefs: ["u.writing.ccss.l-4-2"],
      evidenceStatements: [
        "Edits their own multi-paragraph piece applying capitalization, quotation, comma, and spelling conventions together",
        "Finds most planted mechanics errors in a provided passage in one pass",
      ],
    },

    // Sentence construction — L.4.3 lettered parts, then the umbrella.
    {
      id: "ccss-writing.4.L.3a",
      title: "Say exactly what you mean",
      description:
        "I can swap vague words for precise ones so the reader pictures just what I intend.",
      subject: "writing",
      gradeBand: "4",
      frameworkRefs: [{ framework: "CCSS-ELA", code: "L.4.3a" }],
      prerequisites: ["ccss-writing.3.L.3a"],
      subDomain: "sentence-construction",
      universeRefs: ["u.writing.ccss.l-4-3a"],
      evidenceStatements: [
        "Replaces vague words such as thing, stuff, or nice with words that pin down the intended meaning",
        "Chooses between near-synonyms, such as stroll versus march, to express the idea precisely",
      ],
    },
    {
      id: "ccss-writing.4.L.3b",
      title: "Pick punctuation for its effect",
      description:
        "I can choose between marks like a dash, a period, or an exclamation point to change how a line lands.",
      subject: "writing",
      gradeBand: "4",
      frameworkRefs: [{ framework: "CCSS-ELA", code: "L.4.3b" }],
      prerequisites: ["ccss-writing.4.L.2c"],
      subDomain: "sentence-construction",
      universeRefs: ["u.writing.ccss.l-4-3b"],
      evidenceStatements: [
        "Punctuates the same sentence two ways and tells or shows how the feel changes",
        "Selects the punctuation that creates a stated effect, such as excitement or a dramatic pause",
      ],
    },
    {
      id: "ccss-writing.4.L.3c",
      title: "Know when the moment calls for formal English",
      description:
        "I can tell which situations need formal English, like a presentation, and which allow casual talk.",
      subject: "writing",
      gradeBand: "4",
      frameworkRefs: [{ framework: "CCSS-ELA", code: "L.4.3c" }],
      prerequisites: ["ccss-writing.3.L.3b"],
      subDomain: "sentence-construction",
      universeRefs: ["u.writing.ccss.l-4-3c"],
      evidenceStatements: [
        "Sorts situations such as presenting to the class and chatting in a small group by whether formal English is expected",
        "Produces a formal and an informal version of the same request and matches each to its situation",
      ],
    },
    {
      id: "ccss-writing.4.L.3",
      title: "Tune word, mark, and register to your purpose",
      description:
        "I can adjust my word choices, punctuation, and formality so a piece works for its purpose.",
      subject: "writing",
      gradeBand: "4",
      frameworkRefs: [{ framework: "CCSS-ELA", code: "L.4.3" }],
      prerequisites: ["ccss-writing.4.L.3a", "ccss-writing.4.L.3b", "ccss-writing.4.L.3c"],
      subDomain: "sentence-construction",
      universeRefs: ["u.writing.ccss.l-4-3"],
      evidenceStatements: [
        "Revises a draft so word precision, punctuation effects, and formality all serve the stated purpose and audience",
        "Explains or shows one choice of each kind made during the revision",
      ],
    },

    // Opinion writing — W.4.1 and its lettered parts.
    {
      id: "ccss-writing.4.W.1a",
      title: "Open with a stance and a grouped plan",
      description:
        "I can introduce my topic clearly, take a position, and group related ideas so my piece has a shape.",
      subject: "writing",
      gradeBand: "4",
      frameworkRefs: [{ framework: "CCSS-ELA", code: "W.4.1a" }],
      prerequisites: ["ccss-writing.3.W.1a"],
      subDomain: "opinion-argument",
      universeRefs: ["u.writing.ccss.w-4-1a"],
      evidenceStatements: [
        "Writes an introduction that presents the topic clearly and states an opinion on it",
        "Plans a structure in which related ideas sit together in groups that serve the writer's purpose",
      ],
    },
    {
      id: "ccss-writing.4.W.1b",
      title: "Anchor each reason in facts",
      description:
        "I can support every reason I give with facts and details, not just with another claim.",
      subject: "writing",
      gradeBand: "4",
      frameworkRefs: [{ framework: "CCSS-ELA", code: "W.4.1b" }],
      prerequisites: ["ccss-writing.3.W.1b"],
      subDomain: "opinion-argument",
      universeRefs: ["u.writing.ccss.w-4-1b"],
      evidenceStatements: [
        "Backs each stated reason with at least one fact or concrete detail",
        "Tells apart a reason supported by information from a bare assertion in a sample argument",
      ],
    },
    {
      id: "ccss-writing.4.W.1c",
      title: "Bridge ideas with richer connectors",
      description:
        "I can move past plain 'because', choosing a bridging phrase that fits the job each reason does in my piece.",
      subject: "writing",
      gradeBand: "4",
      frameworkRefs: [{ framework: "CCSS-ELA", code: "W.4.1c" }],
      prerequisites: ["ccss-writing.3.W.1c"],
      subDomain: "opinion-argument",
      universeRefs: ["u.writing.ccss.w-4-1c"],
      evidenceStatements: [
        "Connects opinion and reasons using phrase-level links such as for instance, in order to, and in addition",
        "Upgrades repetitive links in a draft, varying the connectors while keeping the logic",
      ],
    },
    {
      id: "ccss-writing.4.W.1d",
      title: "Conclude in step with your opinion",
      description:
        "I can end my piece with a conclusion that clearly belongs to the opinion I argued.",
      subject: "writing",
      gradeBand: "4",
      frameworkRefs: [{ framework: "CCSS-ELA", code: "W.4.1d" }],
      prerequisites: ["ccss-writing.3.W.1d"],
      subDomain: "opinion-argument",
      universeRefs: ["u.writing.ccss.w-4-1d"],
      evidenceStatements: [
        "Writes a concluding statement or section explicitly related to the opinion presented",
        "Spots a conclusion that drifts from the stated opinion and revises it to match",
      ],
    },
    {
      id: "ccss-writing.4.W.1",
      title: "Argue a position with reasons and information",
      description:
        "I can write a complete opinion piece where grouped ideas, factual support, and the ending all serve my view.",
      subject: "writing",
      gradeBand: "4",
      frameworkRefs: [{ framework: "CCSS-ELA", code: "W.4.1" }],
      prerequisites: [
        "ccss-writing.4.W.1a",
        "ccss-writing.4.W.1b",
        "ccss-writing.4.W.1c",
        "ccss-writing.4.W.1d",
      ],
      subDomain: "opinion-argument",
      universeRefs: ["u.writing.ccss.w-4-1"],
      evidenceStatements: [
        "Produces a full opinion piece on a topic or text supported by reasons and information, organized in grouped paragraphs",
        "Maintains the point of view consistently from introduction through conclusion",
      ],
    },

    // Informative writing — W.4.2 lettered parts a-d (new skills; the
    // attested ccss-writing.4.W.2 parent honestly covers the umbrella
    // and letter e — see the SME sheet's parent-standard decisions).
    {
      id: "ccss-writing.4.W.2a",
      title: "Structure information with sections and visuals",
      description:
        "I can organize an informative piece into paragraphs and sections with headings or pictures where they help.",
      subject: "writing",
      gradeBand: "4",
      frameworkRefs: [{ framework: "CCSS-ELA", code: "W.4.2a" }],
      prerequisites: ["ccss-writing.3.W.2a"],
      subDomain: "informative",
      universeRefs: ["u.writing.ccss.w-4-2a"],
      evidenceStatements: [
        "Introduces a topic clearly and arranges related information into paragraphs and sections",
        "Adds formatting such as headings, illustrations, or multimedia where it aids comprehension",
      ],
    },
    {
      id: "ccss-writing.4.W.2b",
      title: "Develop your topic from every angle",
      description:
        "I can grow each paragraph by mixing different kinds of support, from a quoted line to a defined term.",
      subject: "writing",
      gradeBand: "4",
      frameworkRefs: [{ framework: "CCSS-ELA", code: "W.4.2b" }],
      prerequisites: ["ccss-writing.3.W.2b"],
      subDomain: "informative",
      universeRefs: ["u.writing.ccss.w-4-2b"],
      evidenceStatements: [
        "Develops a topic using at least three kinds of support, such as facts, definitions, concrete details, quotations, or examples",
        "Matches each piece of support to the paragraph it belongs in",
      ],
    },
    {
      id: "ccss-writing.4.W.2c",
      title: "Link facts so the thread shows",
      description:
        "I can slip joining words between my facts so one idea hands the reader on to the next.",
      subject: "writing",
      gradeBand: "4",
      frameworkRefs: [{ framework: "CCSS-ELA", code: "W.4.2c" }],
      prerequisites: ["ccss-writing.3.W.2c"],
      subDomain: "informative",
      universeRefs: ["u.writing.ccss.w-4-2c"],
      evidenceStatements: [
        "Links ideas within groups of information using words and phrases such as another, for example, also, and because",
        "Chooses the connector that signals the intended relation, such as cause or addition",
      ],
    },
    {
      id: "ccss-writing.4.W.2d",
      title: "Teach with the subject's own words",
      description:
        "I can trade everyday words for the exact terms people who study my topic would pick.",
      subject: "writing",
      gradeBand: "4",
      frameworkRefs: [{ framework: "CCSS-ELA", code: "W.4.2d" }],
      prerequisites: ["ccss-writing.3.L.3a"],
      subDomain: "informative",
      universeRefs: ["u.writing.ccss.w-4-2d"],
      evidenceStatements: [
        "Uses domain-specific vocabulary correctly when informing about a topic",
        "Replaces loose wording in an explanation with precise, subject-appropriate language",
      ],
    },
    {
      // Whole-piece integration for the w-4-2 umbrella (adversarial-review
      // follow-up): the attested ccss-writing.4.W.2 parent teaches fact
      // grouping and a closing (letter e), while this skill integrates
      // letters a-d into authoring the complete grade-4 informative
      // piece, in symmetry with the grade-3/5 composition skills. The
      // attested parent's letters live cross-graph, so prerequisites are
      // the in-graph letter skills.
      id: "ccss-writing.4.W.2.whole-piece",
      title: "Assemble a complete grade-four article",
      description:
        "I can bring my sections, support, links, and subject words together into one article that teaches my topic.",
      subject: "writing",
      gradeBand: "4",
      frameworkRefs: [{ framework: "CCSS-ELA", code: "W.4.2" }],
      prerequisites: [
        "ccss-writing.4.W.2a",
        "ccss-writing.4.W.2b",
        "ccss-writing.4.W.2c",
        "ccss-writing.4.W.2d",
      ],
      subDomain: "informative",
      universeRefs: ["u.writing.ccss.w-4-2"],
      evidenceStatements: [
        "Drafts an informative piece whose introduction, grouped sections, linking words, precise vocabulary, and closing all appear and all serve the same topic",
        "Checks their own draft against a parts checklist and repairs the element that is missing or off-topic",
      ],
    },

    // Narrative writing — W.4.3 and its lettered parts.
    {
      id: "ccss-writing.4.W.3a",
      title: "Orient your reader before the action",
      description:
        "I can open a story so the reader knows the situation, the narrator or characters, and where events are headed.",
      subject: "writing",
      gradeBand: "4",
      frameworkRefs: [{ framework: "CCSS-ELA", code: "W.4.3a" }],
      prerequisites: ["ccss-writing.3.W.3a"],
      subDomain: "narrative",
      universeRefs: ["u.writing.ccss.w-4-3a"],
      evidenceStatements: [
        "Writes an opening that orients the reader to the situation and introduces a narrator or characters",
        "Organizes the story's events into a sequence that unfolds naturally from that opening",
      ],
    },
    {
      id: "ccss-writing.4.W.3b",
      title: "Deepen events with talk and detail",
      description:
        "I can grow each story event with dialogue and description that show how characters respond.",
      subject: "writing",
      gradeBand: "4",
      frameworkRefs: [{ framework: "CCSS-ELA", code: "W.4.3b" }],
      prerequisites: ["ccss-writing.3.W.3b"],
      subDomain: "narrative",
      universeRefs: ["u.writing.ccss.w-4-3b"],
      evidenceStatements: [
        "Develops an event using both dialogue and description rather than a bare report of what happened",
        "Shows a character's response to a situation through words, actions, or inner reaction",
      ],
    },
    {
      id: "ccss-writing.4.W.3c",
      title: "Move through time with varied transitions",
      description:
        "I can manage my story's timeline with a range of transition words and phrases, not just then.",
      subject: "writing",
      gradeBand: "4",
      frameworkRefs: [{ framework: "CCSS-ELA", code: "W.4.3c" }],
      prerequisites: ["ccss-writing.3.W.3c"],
      subDomain: "narrative",
      universeRefs: ["u.writing.ccss.w-4-3c"],
      evidenceStatements: [
        "Uses a variety of transitional words and phrases to manage event order across a story",
        "Revises a draft that overuses one transition, replacing repeats with varied alternatives",
      ],
    },
    {
      id: "ccss-writing.4.W.3d",
      title: "Make the reader see, hear, and feel it",
      description:
        "I can choose concrete words and sensory details that put the reader inside the event.",
      subject: "writing",
      gradeBand: "4",
      frameworkRefs: [{ framework: "CCSS-ELA", code: "W.4.3d" }],
      prerequisites: ["ccss-writing.3.W.3b"],
      subDomain: "narrative",
      universeRefs: ["u.writing.ccss.w-4-3d"],
      evidenceStatements: [
        "Conveys an experience using concrete words and details of sight, sound, touch, smell, or taste",
        "Upgrades a vague sentence into one with precise, sensory language",
      ],
    },
    {
      id: "ccss-writing.4.W.3e",
      title: "End where your events lead",
      description: "I can write an ending that follows naturally from what happened in my story.",
      subject: "writing",
      gradeBand: "4",
      frameworkRefs: [{ framework: "CCSS-ELA", code: "W.4.3e" }],
      prerequisites: ["ccss-writing.3.W.3d"],
      subDomain: "narrative",
      universeRefs: ["u.writing.ccss.w-4-3e"],
      evidenceStatements: [
        "Writes a conclusion that follows from the narrated experiences or events rather than appearing from nowhere",
        "Matches candidate endings to the stories they logically complete",
      ],
    },
    {
      id: "ccss-writing.4.W.3",
      title: "Tell a developed story with technique",
      description:
        "I can write a full narrative that orients the reader, develops events, manages time, and lands its ending.",
      subject: "writing",
      gradeBand: "4",
      frameworkRefs: [{ framework: "CCSS-ELA", code: "W.4.3" }],
      prerequisites: [
        "ccss-writing.4.W.3a",
        "ccss-writing.4.W.3b",
        "ccss-writing.4.W.3c",
        "ccss-writing.4.W.3d",
        "ccss-writing.4.W.3e",
      ],
      subDomain: "narrative",
      universeRefs: ["u.writing.ccss.w-4-3"],
      evidenceStatements: [
        "Produces a complete real or imagined narrative using dialogue, description, sensory detail, and varied transitions",
        "Keeps the orientation, event development, and conclusion working as one coherent story",
      ],
    },

    // Production, technology, research — W.4 codes.
    {
      id: "ccss-writing.4.W.4",
      title: "Shape a piece for its task, purpose, and audience",
      description:
        "I can write clearly and organize my ideas to fit what the task needs and who will read it.",
      subject: "writing",
      gradeBand: "4",
      frameworkRefs: [{ framework: "CCSS-ELA", code: "W.4.4" }],
      prerequisites: ["ccss-writing.3.W.5"],
      subDomain: "revision",
      universeRefs: ["u.writing.ccss.w-4-4"],
      evidenceStatements: [
        "Produces a clear, coherent piece whose development and organization match a stated task, purpose, and audience",
        "Reworks the same content for a different audience, changing organization or detail level appropriately",
      ],
    },
    {
      id: "ccss-writing.4.W.6",
      title: "Produce and publish a full page online",
      description:
        "I can use the internet and writing tools to draft, share, and improve about a page of writing in one sitting.",
      subject: "writing",
      gradeBand: "4",
      frameworkRefs: [{ framework: "CCSS-ELA", code: "W.4.6" }],
      prerequisites: ["ccss-writing.3.W.6", "aivo.writing.4.sustained-typing"],
      subDomain: "revision",
      universeRefs: ["u.writing.ccss.w-4-6"],
      evidenceStatements: [
        "Produces about a page of writing in one sitting using a keyboard or accessible input, with some adult help",
        "Shares the piece online with a class tool and responds to a collaborator's addition or comment",
      ],
    },
    {
      id: "ccss-writing.4.W.7",
      title: "Investigate a topic from several angles",
      description:
        "I can build knowledge through a research project that explores different aspects of one topic.",
      subject: "writing",
      gradeBand: "4",
      frameworkRefs: [{ framework: "CCSS-ELA", code: "W.4.7" }],
      prerequisites: ["ccss-writing.3.W.7"],
      subDomain: "research",
      universeRefs: ["u.writing.ccss.w-4-7"],
      evidenceStatements: [
        "Conducts a short research project that investigates at least two different aspects of one topic",
        "Shows how the gathered information fits together into knowledge about the whole topic",
      ],
    },
    {
      id: "ccss-writing.4.W.8",
      title: "Collect, sort, and credit your information",
      description:
        "I can gather relevant facts, take notes in categories, and list the sources they came from.",
      subject: "writing",
      gradeBand: "4",
      frameworkRefs: [{ framework: "CCSS-ELA", code: "W.4.8" }],
      prerequisites: ["ccss-writing.3.W.8"],
      subDomain: "research",
      universeRefs: ["u.writing.ccss.w-4-8"],
      evidenceStatements: [
        "Gathers relevant information from experience and from print and digital sources, filtering out what does not bear on the question",
        "Takes categorized notes and provides a list of the sources used",
      ],
    },
    {
      id: "ccss-writing.4.W.9a",
      title: "Write about stories with text evidence",
      description:
        "I can use details from a story, drama, or poem as evidence when I write about it.",
      subject: "writing",
      gradeBand: "4",
      frameworkRefs: [{ framework: "CCSS-ELA", code: "W.4.9a" }],
      prerequisites: ["ccss-writing.3.W.8"],
      subDomain: "research",
      universeRefs: ["u.writing.ccss.w-4-9a"],
      evidenceStatements: [
        "Writes about a story, drama, or poem citing specific details, such as a character's thoughts, words, or actions, as evidence",
        "Chooses the text detail that actually supports a given claim about the literature",
      ],
      // Depends on grade-4 reading-standards skills that live in the
      // attested ELA graphs; within this graph it builds on note-taking.
    },
    {
      id: "ccss-writing.4.W.9b",
      title: "Write about information texts with evidence",
      description:
        "I can back up what I write about an informational text with reasons and evidence from it.",
      subject: "writing",
      gradeBand: "4",
      frameworkRefs: [{ framework: "CCSS-ELA", code: "W.4.9b" }],
      prerequisites: ["ccss-writing.3.W.8"],
      subDomain: "research",
      universeRefs: ["u.writing.ccss.w-4-9b"],
      evidenceStatements: [
        "Writes about an informational text explaining how the author uses reasons and evidence to support points",
        "Quotes or paraphrases the passage that supports each claim made about the text",
      ],
    },
    {
      id: "ccss-writing.4.W.9",
      title: "Ground your analysis in what the text says",
      description:
        "I can pull evidence from fiction or nonfiction to support my analysis, reflection, or research.",
      subject: "writing",
      gradeBand: "4",
      frameworkRefs: [{ framework: "CCSS-ELA", code: "W.4.9" }],
      prerequisites: ["ccss-writing.4.W.9a", "ccss-writing.4.W.9b"],
      subDomain: "research",
      universeRefs: ["u.writing.ccss.w-4-9"],
      evidenceStatements: [
        "Draws evidence from literary or informational texts to support a written analysis or research point",
        "Keeps each cited detail clearly tied to the claim it supports",
      ],
    },
    {
      id: "ccss-writing.4.W.10",
      title: "Keep a steady writing practice",
      description:
        "I can carry long projects through research and revision, and still turn out short pieces in one sitting.",
      subject: "writing",
      gradeBand: "4",
      frameworkRefs: [{ framework: "CCSS-ELA", code: "W.4.10" }],
      prerequisites: ["ccss-writing.4.W.1", "ccss-writing.4.W.3", "ccss-writing.4.W.4"],
      subDomain: "revision",
      universeRefs: ["u.writing.ccss.w-4-10"],
      evidenceStatements: [
        "Maintains one extended piece across days that include research, reflection, and revision stages",
        "Produces discipline-specific short pieces in single sittings for different tasks and audiences, at the learner's own pace",
      ],
    },

    // ---- Grade 5 ----
    // Handwriting & transcription (Aivo-scope).
    {
      id: "aivo.writing.5.fast-usable-notes",
      title: "Catch spoken ideas in notes you can reread",
      description:
        "I can take handwritten notes on a short talk, using shortcuts I can still read later.",
      subject: "writing",
      gradeBand: "5",
      frameworkRefs: [],
      prerequisites: ["aivo.writing.4.joined-cursive-sentences"],
      subDomain: "handwriting-transcription",
      universeRefs: ["u.writing.aivo.handwriting-transcription.5.fast-usable-notes"],
      evidenceStatements: [
        "Takes handwritten notes during a short spoken passage that capture its key points, with replays or pauses available as an access need",
        "Uses abbreviations or symbols while note-taking and rereads them accurately later the same day",
      ],
    },
    {
      id: "aivo.writing.5.format-typed-piece",
      title: "Lay out a typed piece cleanly",
      description:
        "I can give a typed piece a title line, paragraph breaks, and even spacing without changing its words.",
      subject: "writing",
      gradeBand: "5",
      frameworkRefs: [],
      prerequisites: ["aivo.writing.2.type-full-sentence"],
      subDomain: "handwriting-transcription",
      universeRefs: ["u.writing.aivo.handwriting-transcription.5.format-typed-piece"],
      evidenceStatements: [
        "Formats an existing typed piece with a title line, paragraph breaks, and consistent spacing using editor controls",
        "Leaves the wording unchanged while formatting, confirmed by comparing before and after",
      ],
    },
    {
      id: "aivo.writing.5.type-twenty-wpm",
      title: "Type from a page with steady accuracy",
      description:
        "I can copy-type from a printed page smoothly, spelling familiar words right as I go.",
      subject: "writing",
      gradeBand: "5",
      frameworkRefs: [],
      prerequisites: ["aivo.writing.4.sustained-typing"],
      subDomain: "handwriting-transcription",
      universeRefs: ["u.writing.aivo.handwriting-transcription.5.type-twenty-wpm"],
      evidenceStatements: [
        "Transcribes from a printed source with spelling errors only in unfamiliar words",
        "Builds toward a working rate of roughly 20 words per minute, observed from ordinary work samples rather than timed drills, at the learner's own pace",
      ],
    },

    // Sentence construction — L.5.1 lettered parts, then the umbrella.
    {
      id: "ccss-writing.5.L.1a",
      title: "Explain the little connectors' jobs",
      description:
        "I can tell what conjunctions, prepositions, and interjections do, in general and in a specific sentence.",
      subject: "writing",
      gradeBand: "5",
      frameworkRefs: [{ framework: "CCSS-ELA", code: "L.5.1a" }],
      prerequisites: ["ccss-writing.3.L.1a", "ccss-writing.4.L.1e"],
      subDomain: "sentence-construction",
      universeRefs: ["u.writing.ccss.l-5-1a"],
      evidenceStatements: [
        "Identifies the conjunctions, prepositions, and interjections in a sentence and states each one's general function",
        "Explains or shows what a particular conjunction or preposition is doing in that specific sentence",
      ],
    },
    {
      id: "ccss-writing.5.L.1b",
      title: "Use the have-tenses for finished action",
      description:
        "I can use forms like had walked, have walked, and will have walked to relate actions in time.",
      subject: "writing",
      gradeBand: "5",
      frameworkRefs: [{ framework: "CCSS-ELA", code: "L.5.1b" }],
      prerequisites: ["ccss-writing.4.L.1b"],
      subDomain: "sentence-construction",
      universeRefs: ["u.writing.ccss.l-5-1b"],
      evidenceStatements: [
        "Forms the past, present, and future perfect of a given verb",
        "Chooses a perfect tense to show one action finished before another, such as 'I had walked home before it rained'",
      ],
    },
    {
      id: "ccss-writing.5.L.1c",
      title: "Pick the tense that fits the timeline",
      description:
        "I can choose among all the tenses I know to express times, sequences, states, and conditions.",
      subject: "writing",
      gradeBand: "5",
      frameworkRefs: [{ framework: "CCSS-ELA", code: "L.5.1c" }],
      prerequisites: ["ccss-writing.5.L.1b"],
      subDomain: "sentence-construction",
      universeRefs: ["u.writing.ccss.l-5-1c"],
      evidenceStatements: [
        "Selects the verb tense that conveys a described time relation, sequence, state, or condition",
        "Writes a short passage whose mixed tenses correctly reflect when each event happens",
      ],
    },
    {
      id: "ccss-writing.5.L.1d",
      title: "Catch tense shifts that jar the reader",
      description:
        "I can notice when a passage hops between tenses for no reason, and settle it.",
      subject: "writing",
      gradeBand: "5",
      frameworkRefs: [{ framework: "CCSS-ELA", code: "L.5.1d" }],
      prerequisites: ["ccss-writing.5.L.1c"],
      subDomain: "sentence-construction",
      universeRefs: ["u.writing.ccss.l-5-1d"],
      evidenceStatements: [
        "Finds the inappropriate tense shifts in a passage and corrects them to a consistent timeline",
        "Distinguishes a justified tense change, such as a flashback, from an accidental shift",
      ],
    },
    {
      id: "ccss-writing.5.L.1e",
      title: "Pair up either/or and neither/nor",
      description:
        "I can use paired conjunctions like either/or and neither/nor with both halves in place.",
      subject: "writing",
      gradeBand: "5",
      frameworkRefs: [{ framework: "CCSS-ELA", code: "L.5.1e" }],
      prerequisites: ["ccss-writing.3.L.1h"],
      subDomain: "sentence-construction",
      universeRefs: ["u.writing.ccss.l-5-1e"],
      evidenceStatements: [
        "Completes sentences using correlative pairs such as either/or, neither/nor, and both/and",
        "Writes an original sentence with a correlative pair joining parallel parts",
      ],
    },
    {
      id: "ccss-writing.5.L.1",
      title: "Command tense and connection in one passage",
      description:
        "I can keep tenses consistent and connectors well chosen through a whole piece of my writing.",
      subject: "writing",
      gradeBand: "5",
      frameworkRefs: [{ framework: "CCSS-ELA", code: "L.5.1" }],
      prerequisites: ["ccss-writing.5.L.1d", "ccss-writing.5.L.1e"],
      subDomain: "sentence-construction",
      universeRefs: ["u.writing.ccss.l-5-1"],
      evidenceStatements: [
        "Writes a passage using perfect tenses and paired conjunctions correctly, with no unjustified tense shifts",
        "Edits a flawed passage for tense consistency and conjunction use together",
      ],
    },

    // Sentence construction — L.5.2 lettered parts, then the umbrella.
    {
      id: "ccss-writing.5.L.2a",
      title: "Keep list items cleanly separated",
      description: "I can punctuate every item in a series so the list reads without a stumble.",
      subject: "writing",
      gradeBand: "5",
      frameworkRefs: [{ framework: "CCSS-ELA", code: "L.5.2a" }],
      prerequisites: ["ccss-writing.4.L.2c"],
      subDomain: "sentence-construction",
      universeRefs: ["u.writing.ccss.l-5-2a"],
      evidenceStatements: [
        "Punctuates series of words, phrases, and longer items correctly in their own sentences",
        "Fixes a series whose missing or misplaced punctuation makes items run together",
      ],
    },
    {
      id: "ccss-writing.5.L.2b",
      title: "Set off your sentence's warm-up",
      description:
        "I can put a comma after an opening phrase, like After the game, before the main idea starts.",
      subject: "writing",
      gradeBand: "5",
      frameworkRefs: [{ framework: "CCSS-ELA", code: "L.5.2b" }],
      prerequisites: ["ccss-writing.4.L.2c"],
      subDomain: "sentence-construction",
      universeRefs: ["u.writing.ccss.l-5-2b"],
      evidenceStatements: [
        "Places a comma after introductory words, phrases, or clauses in their own sentences",
        "Identifies where the introductory element ends and the main clause begins",
      ],
    },
    {
      id: "ccss-writing.5.L.2c",
      title: "Comma off the asides and call-outs",
      description:
        "I can use commas around yes, no, tag questions, and names I address, like Is that you, Steve?",
      subject: "writing",
      gradeBand: "5",
      frameworkRefs: [{ framework: "CCSS-ELA", code: "L.5.2c" }],
      prerequisites: ["ccss-writing.4.L.2c"],
      subDomain: "sentence-construction",
      universeRefs: ["u.writing.ccss.l-5-2c"],
      evidenceStatements: [
        "Sets off yes and no, tag questions, and direct address with commas in written sentences",
        "Adds the missing commas to dialogue lines that greet, confirm, or call someone by name",
      ],
    },
    {
      id: "ccss-writing.5.L.2d",
      title: "Dress titles in the right marks",
      description:
        "I can mark work titles with italics, underlining, or quotation marks, matching the kind of work.",
      subject: "writing",
      gradeBand: "5",
      frameworkRefs: [{ framework: "CCSS-ELA", code: "L.5.2d" }],
      prerequisites: ["ccss-writing.3.L.2a"],
      subDomain: "sentence-construction",
      universeRefs: ["u.writing.ccss.l-5-2d"],
      evidenceStatements: [
        "Formats book, article, song, and poem titles with underlining, italics, or quotation marks as conventions require",
        "Fixes title formatting in sentences that mark them wrongly or not at all",
      ],
    },
    {
      id: "ccss-writing.5.L.2e",
      title: "Own your grade-five spelling",
      description:
        "I can spell the words fifth graders need, reaching for a reference when a word resists.",
      subject: "writing",
      gradeBand: "5",
      frameworkRefs: [{ framework: "CCSS-ELA", code: "L.5.2e" }],
      prerequisites: ["ccss-writing.4.L.2d"],
      subDomain: "sentence-construction",
      universeRefs: ["u.writing.ccss.l-5-2e"],
      evidenceStatements: [
        "Spells grade-appropriate words, including multisyllabic and affixed forms, correctly in independent writing",
        "Verifies hard words with print or digital references and applies the correction",
      ],
    },
    {
      id: "ccss-writing.5.L.2",
      title: "Punctuate like a grade-five editor",
      description:
        "I can carry series commas, opener commas, aside commas, and title marks through a full piece.",
      subject: "writing",
      gradeBand: "5",
      frameworkRefs: [{ framework: "CCSS-ELA", code: "L.5.2" }],
      // Prerequisites close over every letter the evidence exercises:
      // series commas (2a), opener commas (2b), aside commas (2c), title
      // marks (2d), spelling (2e).
      prerequisites: [
        "ccss-writing.5.L.2a",
        "ccss-writing.5.L.2b",
        "ccss-writing.5.L.2c",
        "ccss-writing.5.L.2d",
        "ccss-writing.5.L.2e",
      ],
      subDomain: "sentence-construction",
      universeRefs: ["u.writing.ccss.l-5-2"],
      evidenceStatements: [
        "Applies the grade-five comma and title conventions together across their own multi-paragraph piece",
        "Corrects most planted punctuation and spelling errors in a provided passage in one editing pass",
      ],
    },

    // Sentence construction — L.5.3 lettered parts, then the umbrella.
    {
      id: "ccss-writing.5.L.3a",
      title: "Resculpt sentences for sharper style",
      description:
        "I can expand, combine, or trim my sentences to sharpen meaning and keep readers interested.",
      subject: "writing",
      gradeBand: "5",
      frameworkRefs: [{ framework: "CCSS-ELA", code: "L.5.3a" }],
      prerequisites: ["ccss-writing.4.L.1f"],
      subDomain: "sentence-construction",
      universeRefs: ["u.writing.ccss.l-5-3a"],
      evidenceStatements: [
        "Combines choppy sentences, splits an overloaded one, or trims extra words, improving the passage's flow",
        "Explains or shows how a specific change sharpened meaning, interest, or style",
      ],
    },
    {
      id: "ccss-writing.5.L.3b",
      title: "Compare the Englishes you meet in books",
      description:
        "I can notice how dialects and registers differ in stories, plays, and poems, and what each adds.",
      subject: "writing",
      gradeBand: "5",
      frameworkRefs: [{ framework: "CCSS-ELA", code: "L.5.3b" }],
      prerequisites: ["ccss-writing.4.L.3c"],
      subDomain: "sentence-construction",
      universeRefs: ["u.writing.ccss.l-5-3b"],
      evidenceStatements: [
        "Compares how two characters or texts use different varieties of English, naming a concrete difference",
        "Tells or shows what a dialect or register choice adds to a story, drama, or poem",
      ],
      // Neurodiversity note: dialects are treated as varieties with their
      // own rules, never as errors.
    },
    {
      id: "ccss-writing.5.L.3",
      title: "Use language knowledge as a craft tool",
      description:
        "I can apply what I know about sentences and language varieties whenever I write, speak, read, or listen.",
      subject: "writing",
      gradeBand: "5",
      frameworkRefs: [{ framework: "CCSS-ELA", code: "L.5.3" }],
      prerequisites: ["ccss-writing.5.L.3a", "ccss-writing.5.L.3b"],
      subDomain: "sentence-construction",
      universeRefs: ["u.writing.ccss.l-5-3"],
      evidenceStatements: [
        "Revises their own passage for sentence variety and register in the same pass",
        "Connects a language observation from reading or listening to a choice in their own writing",
      ],
    },

    // Opinion writing — W.5.1c and W.5.1d (new skills; the attested
    // ccss-writing.5.W.1 parent honestly covers the umbrella plus
    // letters a and b — see the SME sheet's parent-standard decisions).
    {
      id: "ccss-writing.5.W.1c",
      title: "Link claims with clause-level connectors",
      description:
        "I can join my opinion and reasons with connectors like consequently and specifically.",
      subject: "writing",
      gradeBand: "5",
      frameworkRefs: [{ framework: "CCSS-ELA", code: "W.5.1c" }],
      prerequisites: ["ccss-writing.4.W.1c"],
      subDomain: "opinion-argument",
      universeRefs: ["u.writing.ccss.w-5-1c"],
      evidenceStatements: [
        "Connects opinion and reasons using words, phrases, and clauses such as consequently and specifically",
        "Chooses the connector whose logical force matches the relation, such as consequence versus example",
      ],
    },
    {
      id: "ccss-writing.5.W.1d",
      title: "Close the case you argued",
      description:
        "I can write an ending that gathers my reasons back into the opinion they support.",
      subject: "writing",
      gradeBand: "5",
      frameworkRefs: [{ framework: "CCSS-ELA", code: "W.5.1d" }],
      prerequisites: ["ccss-writing.4.W.1d"],
      subDomain: "opinion-argument",
      universeRefs: ["u.writing.ccss.w-5-1d"],
      evidenceStatements: [
        "Writes a concluding statement or section that is explicitly related to the opinion presented and echoes its strongest reasons",
        "Strengthens a flat conclusion so it draws on the piece's own reasons",
      ],
    },
    {
      // Scope remainder of the attested ccss-writing.5.W.1 ("groups my
      // reasons logically and supports them with facts"): W.5.1a also
      // asks the writer to introduce the topic or text clearly and state
      // an opinion, which that description does not teach
      // (scope_conflict in the SME sheet). Both skills list w-5-1a.
      id: "ccss-writing.5.W.1.intro-stance",
      title: "Open with your topic and your stand",
      description:
        "I can open my opinion piece by naming my topic and telling readers exactly where I stand.",
      subject: "writing",
      gradeBand: "5",
      frameworkRefs: [{ framework: "CCSS-ELA", code: "W.5.1a" }],
      prerequisites: ["ccss-writing.4.W.1a"],
      subDomain: "opinion-argument",
      universeRefs: ["u.writing.ccss.w-5-1a"],
      evidenceStatements: [
        "Writes an opening paragraph that names the topic or text and makes the writer's opinion unmistakable",
        "Revises a vague opening so a reader can point to the sentence that states the opinion",
      ],
    },
    {
      // Whole-piece integration for the w-5-1 umbrella (adversarial-review
      // follow-up): the attested ccss-writing.5.W.1 parent carries only
      // the structure and fact-support clauses (w-5-1a structure +
      // w-5-1b), so the umbrella entry is carried here, by the skill that
      // integrates stance, connectors, and conclusion into one piece, in
      // symmetry with the grade-3/4 composition skills.
      id: "ccss-writing.5.W.1.whole-piece",
      title: "Build a grade-five opinion piece end to end",
      description:
        "I can carry one point of view from my opening stand through my grouped reasons to a closing that seals it.",
      subject: "writing",
      gradeBand: "5",
      frameworkRefs: [{ framework: "CCSS-ELA", code: "W.5.1" }],
      prerequisites: [
        "ccss-writing.5.W.1.intro-stance",
        "ccss-writing.5.W.1c",
        "ccss-writing.5.W.1d",
      ],
      subDomain: "opinion-argument",
      universeRefs: ["u.writing.ccss.w-5-1"],
      evidenceStatements: [
        "Writes a full opinion piece in which the stated opinion, each grouped reason, and the conclusion can all be traced to one point of view",
        "Repairs a draft whose body argues a different opinion than its opening states",
      ],
    },

    // Informative writing — W.5.2 and its lettered parts.
    {
      id: "ccss-writing.5.W.2a",
      title: "Open with an observation, then focus",
      description:
        "I can start an informative piece with a general observation, narrow to my focus, and group what follows logically.",
      subject: "writing",
      gradeBand: "5",
      frameworkRefs: [{ framework: "CCSS-ELA", code: "W.5.2a" }],
      prerequisites: ["ccss-writing.4.W.2a"],
      subDomain: "informative",
      universeRefs: ["u.writing.ccss.w-5-2a"],
      evidenceStatements: [
        "Writes an introduction that moves from a general observation to a clear focus on the topic",
        "Groups information logically and adds headings or multimedia where they aid the reader",
      ],
    },
    {
      id: "ccss-writing.5.W.2b",
      title: "Choose the support each section needs",
      description:
        "I can decide which mix of facts, quotations, details, and examples develops each part of my topic best.",
      subject: "writing",
      gradeBand: "5",
      frameworkRefs: [{ framework: "CCSS-ELA", code: "W.5.2b" }],
      prerequisites: ["ccss-writing.4.W.2b"],
      subDomain: "informative",
      universeRefs: ["u.writing.ccss.w-5-2b"],
      evidenceStatements: [
        "Develops each section of a topic with support selected to fit it, drawing on facts, definitions, concrete details, quotations, and examples",
        "Justifies or shows why a chosen quotation or example belongs in its section",
      ],
    },
    {
      id: "ccss-writing.5.W.2c",
      title: "Connect ideas across your whole explanation",
      description:
        "I can link ideas within and between sections with connectors like in contrast and especially.",
      subject: "writing",
      gradeBand: "5",
      frameworkRefs: [{ framework: "CCSS-ELA", code: "W.5.2c" }],
      prerequisites: ["ccss-writing.4.W.2c"],
      subDomain: "informative",
      universeRefs: ["u.writing.ccss.w-5-2c"],
      evidenceStatements: [
        "Connects ideas both within a section and across sections using words, phrases, and clauses such as in contrast and especially",
        "Adds a bridging sentence that carries the reader from one section into the next",
      ],
    },
    {
      id: "ccss-writing.5.W.2d",
      title: "Hold your precision through the piece",
      description:
        "I can keep my wording precise and my subject vocabulary steady from the first section to the last.",
      subject: "writing",
      gradeBand: "5",
      frameworkRefs: [{ framework: "CCSS-ELA", code: "W.5.2d" }],
      prerequisites: ["ccss-writing.4.W.2d"],
      subDomain: "informative",
      universeRefs: ["u.writing.ccss.w-5-2d"],
      evidenceStatements: [
        "Uses precise language and domain vocabulary consistently across a whole explanation, defining terms where readers need it",
        "Replaces inconsistent or loose terminology so the same thing is called by the same precise name throughout",
      ],
    },
    {
      id: "ccss-writing.5.W.2e",
      title: "Conclude from your explanation's focus",
      description:
        "I can end an informative piece with a conclusion that ties back to the focus I explained.",
      subject: "writing",
      gradeBand: "5",
      frameworkRefs: [{ framework: "CCSS-ELA", code: "W.5.2e" }],
      prerequisites: ["ccss-writing.3.W.2d"],
      subDomain: "informative",
      universeRefs: ["u.writing.ccss.w-5-2e"],
      evidenceStatements: [
        "Writes a concluding statement or section explicitly related to the information or explanation presented",
        "Revises an ending that ignores the piece's focus so it follows from what was explained",
      ],
    },
    {
      id: "ccss-writing.5.W.2",
      title: "Deliver a fully built explanation",
      description:
        "I can write an informative piece whose focus, sections, connectors, and ending work as one explanation.",
      subject: "writing",
      gradeBand: "5",
      frameworkRefs: [{ framework: "CCSS-ELA", code: "W.5.2" }],
      prerequisites: [
        "ccss-writing.5.W.2a",
        "ccss-writing.5.W.2b",
        "ccss-writing.5.W.2c",
        "ccss-writing.5.W.2d",
        "ccss-writing.5.W.2e",
      ],
      subDomain: "informative",
      universeRefs: ["u.writing.ccss.w-5-2"],
      evidenceStatements: [
        "Produces a complete informative piece that examines a topic and conveys ideas and information clearly",
        "Keeps focus, organization, support, and vocabulary coherent across the entire piece",
      ],
    },

    // Narrative writing — W.5.3 and its lettered parts.
    {
      id: "ccss-writing.5.W.3a",
      title: "Set the stage for the whole arc",
      description:
        "I can open a story with a situation and characters set up so every later event has a place.",
      subject: "writing",
      gradeBand: "5",
      frameworkRefs: [{ framework: "CCSS-ELA", code: "W.5.3a" }],
      prerequisites: ["ccss-writing.4.W.3a"],
      subDomain: "narrative",
      universeRefs: ["u.writing.ccss.w-5-3a"],
      evidenceStatements: [
        "Writes an orientation whose situation, narrator, and characters set up the full sequence of events",
        "Checks a drafted opening against the story's later events and fixes what it fails to set up",
      ],
    },
    {
      id: "ccss-writing.5.W.3b",
      title: "Direct your scenes with pacing",
      description:
        "I can slow a big moment down and move quickly past small ones, using dialogue and description on purpose.",
      subject: "writing",
      gradeBand: "5",
      frameworkRefs: [{ framework: "CCSS-ELA", code: "W.5.3b" }],
      prerequisites: ["ccss-writing.4.W.3b"],
      subDomain: "narrative",
      universeRefs: ["u.writing.ccss.w-5-3b"],
      evidenceStatements: [
        "Uses narrative techniques including dialogue, description, and pacing to develop events and character responses",
        "Expands a key moment and compresses a minor one in the same draft, changing the story's rhythm",
      ],
    },
    {
      id: "ccss-writing.5.W.3c",
      title: "Steer time with phrases and clauses",
      description:
        "I can manage my story's sequence with transitions built from words, phrases, and whole clauses.",
      subject: "writing",
      gradeBand: "5",
      frameworkRefs: [{ framework: "CCSS-ELA", code: "W.5.3c" }],
      prerequisites: ["ccss-writing.4.W.3c"],
      subDomain: "narrative",
      universeRefs: ["u.writing.ccss.w-5-3c"],
      evidenceStatements: [
        "Manages event order using transitional words, phrases, and clauses, such as 'while the others slept'",
        "Uses a transition to handle a jump or overlap in time clearly",
      ],
    },
    {
      id: "ccss-writing.5.W.3d",
      title: "Pick details that earn their place",
      description:
        "I can choose the concrete words and sensory details that carry the exact feeling of a moment.",
      subject: "writing",
      gradeBand: "5",
      frameworkRefs: [{ framework: "CCSS-ELA", code: "W.5.3d" }],
      prerequisites: ["ccss-writing.4.W.3d"],
      subDomain: "narrative",
      universeRefs: ["u.writing.ccss.w-5-3d"],
      evidenceStatements: [
        "Conveys experiences precisely with concrete words and sensory details matched to the moment's mood",
        "Cuts a detail that distracts from a scene and defends or shows the cut",
      ],
    },
    {
      id: "ccss-writing.5.W.3e",
      title: "Resolve what your story set in motion",
      description:
        "I can end my story with a conclusion that answers what the opening and events set up.",
      subject: "writing",
      gradeBand: "5",
      frameworkRefs: [{ framework: "CCSS-ELA", code: "W.5.3e" }],
      prerequisites: ["ccss-writing.4.W.3e"],
      subDomain: "narrative",
      universeRefs: ["u.writing.ccss.w-5-3e"],
      evidenceStatements: [
        "Writes a conclusion that follows from the narrated experiences and resolves the situation the orientation opened",
        "Traces or shows the line from opening to ending that makes the conclusion fit",
      ],
    },
    {
      id: "ccss-writing.5.W.3",
      title: "Compose a paced, detailed narrative",
      description:
        "I can write a full story whose orientation, pacing, transitions, details, and ending work together.",
      subject: "writing",
      gradeBand: "5",
      frameworkRefs: [{ framework: "CCSS-ELA", code: "W.5.3" }],
      prerequisites: [
        "ccss-writing.5.W.3a",
        "ccss-writing.5.W.3b",
        "ccss-writing.5.W.3c",
        "ccss-writing.5.W.3d",
        "ccss-writing.5.W.3e",
      ],
      subDomain: "narrative",
      universeRefs: ["u.writing.ccss.w-5-3"],
      evidenceStatements: [
        "Produces a complete real or imagined narrative using technique, descriptive details, and clear event sequences",
        "Balances scene development and pacing so the story holds together as a whole",
      ],
    },

    // Production, technology, research — W.5 codes.
    {
      id: "ccss-writing.5.W.4",
      title: "Sustain clarity across a longer piece",
      description:
        "I can keep a multi-paragraph piece clear, organized, and tuned to its readers from start to finish.",
      subject: "writing",
      gradeBand: "5",
      frameworkRefs: [{ framework: "CCSS-ELA", code: "W.5.4" }],
      prerequisites: ["ccss-writing.4.W.4"],
      subDomain: "revision",
      universeRefs: ["u.writing.ccss.w-5-4"],
      evidenceStatements: [
        "Produces a clear, coherent multi-paragraph piece whose development and organization suit the task, purpose, and audience",
        "Keeps organization and tone consistent across the entire piece rather than only in single paragraphs",
      ],
    },
    {
      id: "ccss-writing.5.W.5",
      title: "Rewrite, or try a whole new approach",
      description:
        "I can improve a piece by planning, revising, editing, rewriting, or starting again from a better angle.",
      subject: "writing",
      gradeBand: "5",
      frameworkRefs: [{ framework: "CCSS-ELA", code: "W.5.5" }],
      prerequisites: ["ccss-writing.3.W.5"],
      subDomain: "revision",
      universeRefs: ["u.writing.ccss.w-5-5"],
      evidenceStatements: [
        "Carries one piece through planning, revising, and editing with guidance from peers and adults",
        "Rewrites a section, or restarts with a new approach, when revision alone cannot fix the problem, and tells or shows why",
      ],
    },
    {
      id: "ccss-writing.5.W.6",
      title: "Produce multi-page work online",
      description:
        "I can use internet tools to write, share, and collaborate on pieces of two pages or more.",
      subject: "writing",
      gradeBand: "5",
      frameworkRefs: [{ framework: "CCSS-ELA", code: "W.5.6" }],
      prerequisites: ["ccss-writing.4.W.6", "aivo.writing.5.type-twenty-wpm"],
      subDomain: "revision",
      universeRefs: ["u.writing.ccss.w-5-6"],
      evidenceStatements: [
        "Produces a piece of two or more pages in a sitting using a keyboard or accessible input, with some adult help",
        "Uses internet tools to share the work and incorporate a collaborator's input",
      ],
    },
    {
      id: "ccss-writing.5.W.7",
      title: "Weave several sources into one inquiry",
      description:
        "I can run a research project that pulls several sources together to explore parts of a topic.",
      subject: "writing",
      gradeBand: "5",
      frameworkRefs: [{ framework: "CCSS-ELA", code: "W.5.7" }],
      prerequisites: ["ccss-writing.4.W.7"],
      subDomain: "research",
      universeRefs: ["u.writing.ccss.w-5-7"],
      evidenceStatements: [
        "Uses several sources in one short research project investigating different aspects of a topic",
        "Shows where two sources address the same aspect and combines what they say",
      ],
    },
    {
      id: "ccss-writing.5.W.8",
      title: "Summarize sources in your own words",
      description:
        "I can turn what sources say into my own summaries and paraphrases, in notes and finished work, with sources listed.",
      subject: "writing",
      gradeBand: "5",
      frameworkRefs: [{ framework: "CCSS-ELA", code: "W.5.8" }],
      prerequisites: ["ccss-writing.4.W.8"],
      subDomain: "research",
      universeRefs: ["u.writing.ccss.w-5-8"],
      evidenceStatements: [
        "Summarizes or paraphrases source information in notes and in finished writing without copying the source's wording",
        "Provides a list of sources for the gathered information",
      ],
    },
    {
      id: "ccss-writing.5.W.9a",
      title: "Analyze literature on the page",
      description:
        "I can compare characters, settings, or events in a story using details the text actually gives.",
      subject: "writing",
      gradeBand: "5",
      frameworkRefs: [{ framework: "CCSS-ELA", code: "W.5.9a" }],
      prerequisites: ["ccss-writing.4.W.9a"],
      subDomain: "research",
      universeRefs: ["u.writing.ccss.w-5-9a"],
      evidenceStatements: [
        "Writes a comparison of characters, settings, or events in a story or drama, citing specific textual details",
        "Grounds each comparison point in a quoted or paraphrased detail rather than general impressions",
      ],
    },
    {
      id: "ccss-writing.5.W.9b",
      title: "Weigh an author's reasons and evidence",
      description:
        "I can write about which of an author's points are well supported by reasons and evidence, and which are not.",
      subject: "writing",
      gradeBand: "5",
      frameworkRefs: [{ framework: "CCSS-ELA", code: "W.5.9b" }],
      prerequisites: ["ccss-writing.4.W.9b"],
      subDomain: "research",
      universeRefs: ["u.writing.ccss.w-5-9b"],
      evidenceStatements: [
        "Writes about an informational text, identifying which reasons and evidence support which of the author's points",
        "Flags a point the author leaves under-supported and shows the gap",
      ],
    },
    {
      id: "ccss-writing.5.W.9",
      title: "Build written analysis on textual evidence",
      description:
        "I can support my analysis, reflection, and research with evidence drawn from the texts themselves.",
      subject: "writing",
      gradeBand: "5",
      frameworkRefs: [{ framework: "CCSS-ELA", code: "W.5.9" }],
      prerequisites: ["ccss-writing.5.W.9a", "ccss-writing.5.W.9b"],
      subDomain: "research",
      universeRefs: ["u.writing.ccss.w-5-9"],
      evidenceStatements: [
        "Draws evidence from literary and informational texts to support written analysis, reflection, and research",
        "Integrates the cited evidence into their own sentences rather than dropping in unexplained quotes",
      ],
    },
    {
      id: "ccss-writing.5.W.10",
      title: "Run long and short writing in parallel",
      description:
        "I can keep an extended piece moving across sessions while also finishing quick pieces on demand.",
      subject: "writing",
      gradeBand: "5",
      frameworkRefs: [{ framework: "CCSS-ELA", code: "W.5.10" }],
      prerequisites: ["ccss-writing.5.W.2", "ccss-writing.5.W.3", "ccss-writing.5.W.4"],
      subDomain: "revision",
      universeRefs: ["u.writing.ccss.w-5-10"],
      evidenceStatements: [
        "Advances one extended piece through research, reflection, and revision across multiple sessions",
        "Completes single-sitting pieces for a range of discipline-specific tasks, purposes, and audiences, at the learner's own pace",
      ],
    },

    // ---- Grade 6 ----
    // Sentence construction — L.6.1 lettered parts, then the umbrella.
    {
      id: "ccss-writing.6.L.1a",
      title: "Match the pronoun's form to its job",
      description:
        "I can choose between forms like I, me, and my by checking the job the pronoun does in the sentence.",
      subject: "writing",
      gradeBand: "6",
      frameworkRefs: [{ framework: "CCSS-ELA", code: "L.6.1a" }],
      prerequisites: ["ccss-writing.3.L.1f"],
      subDomain: "sentence-construction",
      universeRefs: ["u.writing.ccss.l-6-1a"],
      evidenceStatements: [
        "Selects the subjective, objective, or possessive pronoun form that fits its role in the sentence",
        "Fixes case errors in tricky spots, such as 'my friend and me went' versus 'my friend and I went'",
      ],
    },
    {
      id: "ccss-writing.6.L.1b",
      title: "Add emphasis with -self pronouns",
      description:
        "I can use words like myself to stress who did something, as in 'I built it myself'.",
      subject: "writing",
      gradeBand: "6",
      frameworkRefs: [{ framework: "CCSS-ELA", code: "L.6.1b" }],
      prerequisites: ["ccss-writing.2.L.1c"],
      subDomain: "sentence-construction",
      universeRefs: ["u.writing.ccss.l-6-1b"],
      evidenceStatements: [
        "Uses an intensive pronoun to add emphasis and identifies which noun or pronoun it intensifies",
        "Distinguishes an intensive use, which can be removed, from a reflexive use, which cannot",
      ],
    },
    {
      id: "ccss-writing.6.L.1c",
      title: "Stop your pronouns from switching teams",
      description:
        "I can catch a passage that drifts from they to you, or from one to many, and make it consistent.",
      subject: "writing",
      gradeBand: "6",
      frameworkRefs: [{ framework: "CCSS-ELA", code: "L.6.1c" }],
      prerequisites: ["ccss-writing.3.L.1f"],
      subDomain: "sentence-construction",
      universeRefs: ["u.writing.ccss.l-6-1c"],
      evidenceStatements: [
        "Finds inappropriate shifts in pronoun number or person within a passage and corrects them",
        "Keeps person and number consistent across their own multi-sentence writing",
      ],
    },
    {
      id: "ccss-writing.6.L.1d",
      title: "Clear up who 'it' and 'they' mean",
      description:
        "I can spot a pronoun whose owner is unclear and rewrite the sentence so the reference is certain.",
      subject: "writing",
      gradeBand: "6",
      frameworkRefs: [{ framework: "CCSS-ELA", code: "L.6.1d" }],
      prerequisites: ["ccss-writing.3.L.1f"],
      subDomain: "sentence-construction",
      universeRefs: ["u.writing.ccss.l-6-1d"],
      evidenceStatements: [
        "Identifies vague pronouns with unclear or ambiguous antecedents in a passage",
        "Repairs each one by renaming the noun or restructuring the sentence",
      ],
    },
    {
      id: "ccss-writing.6.L.1e",
      title: "Monitor your own usage and adjust",
      description:
        "I can notice where my language departs from conventional English and use a strategy to smooth it.",
      subject: "writing",
      gradeBand: "6",
      frameworkRefs: [{ framework: "CCSS-ELA", code: "L.6.1e" }],
      prerequisites: ["ccss-writing.5.L.1d"],
      subDomain: "sentence-construction",
      universeRefs: ["u.writing.ccss.l-6-1e"],
      evidenceStatements: [
        "Flags nonstandard constructions in their own or a sample draft intended for a conventional-English audience",
        "Applies a strategy, such as reading aloud, consulting a handbook, or peer check, to revise the flagged spots",
      ],
      // Neurodiversity note: home and community varieties are valid;
      // this skill is about matching conventional English where the
      // audience calls for it, not correcting identity.
    },
    {
      id: "ccss-writing.6.L.1",
      title: "Keep every pronoun pulling its weight",
      description:
        "I can write passages where each pronoun has the right form, a clear owner, and a steady person.",
      subject: "writing",
      gradeBand: "6",
      frameworkRefs: [{ framework: "CCSS-ELA", code: "L.6.1" }],
      prerequisites: ["ccss-writing.6.L.1a", "ccss-writing.6.L.1c", "ccss-writing.6.L.1d"],
      subDomain: "sentence-construction",
      universeRefs: ["u.writing.ccss.l-6-1"],
      evidenceStatements: [
        "Produces a passage whose pronouns are correct in case, consistent in person and number, and unambiguous in reference",
        "Edits a flawed passage for all three pronoun problems in one pass",
      ],
    },

    // Sentence construction — L.6.2 lettered parts, then the umbrella.
    {
      id: "ccss-writing.6.L.2a",
      title: "Fence off the extra information",
      description:
        "I can set off by-the-way parts of a sentence with commas, parentheses, or dashes.",
      subject: "writing",
      gradeBand: "6",
      frameworkRefs: [{ framework: "CCSS-ELA", code: "L.6.2a" }],
      prerequisites: ["ccss-writing.5.L.2b"],
      subDomain: "sentence-construction",
      universeRefs: ["u.writing.ccss.l-6-2a"],
      evidenceStatements: [
        "Punctuates nonrestrictive and parenthetical elements with commas, parentheses, or dashes",
        "Decides whether an element is essential or extra, and punctuates or leaves it accordingly",
      ],
    },
    {
      id: "ccss-writing.6.L.2b",
      title: "Make correct spelling your default",
      description:
        "I can turn in work whose spelling is right because I proofread and check as I go.",
      subject: "writing",
      gradeBand: "6",
      frameworkRefs: [{ framework: "CCSS-ELA", code: "L.6.2b" }],
      prerequisites: ["ccss-writing.5.L.2e"],
      subDomain: "sentence-construction",
      universeRefs: ["u.writing.ccss.l-6-2b"],
      evidenceStatements: [
        "Produces final drafts with conventional spelling throughout",
        "Builds a proofreading habit, catching their own typical misspellings before submitting",
      ],
    },
    {
      id: "ccss-writing.6.L.2",
      title: "Polish mechanics to publication level",
      description:
        "I can finish a piece whose punctuation of extra elements and spelling are ready for readers.",
      subject: "writing",
      gradeBand: "6",
      frameworkRefs: [{ framework: "CCSS-ELA", code: "L.6.2" }],
      prerequisites: ["ccss-writing.6.L.2a", "ccss-writing.6.L.2b"],
      subDomain: "sentence-construction",
      universeRefs: ["u.writing.ccss.l-6-2"],
      evidenceStatements: [
        "Applies capitalization, punctuation of parenthetical elements, and spelling conventions across a finished piece",
        "Leaves no more than minor slips in a final pass over a provided error-seeded draft",
      ],
    },

    // Sentence construction — L.6.3 lettered parts, then the umbrella.
    {
      id: "ccss-writing.6.L.3a",
      title: "Break the pattern before the reader naps",
      description:
        "I can vary how my sentences start and how long they run to keep meaning sharp and readers engaged.",
      subject: "writing",
      gradeBand: "6",
      frameworkRefs: [{ framework: "CCSS-ELA", code: "L.6.3a" }],
      prerequisites: ["ccss-writing.5.L.3a"],
      subDomain: "sentence-construction",
      universeRefs: ["u.writing.ccss.l-6-3a"],
      evidenceStatements: [
        "Revises a passage of same-shaped sentences so openings, lengths, and structures vary",
        "Explains or shows how a specific variation sharpened meaning or improved style",
      ],
    },
    {
      id: "ccss-writing.6.L.3b",
      title: "Hold one voice from start to finish",
      description:
        "I can keep my style and tone steady so my piece sounds like one writer throughout.",
      subject: "writing",
      gradeBand: "6",
      frameworkRefs: [{ framework: "CCSS-ELA", code: "L.6.3b" }],
      prerequisites: ["ccss-writing.4.L.3c"],
      subDomain: "sentence-construction",
      universeRefs: ["u.writing.ccss.l-6-3b"],
      evidenceStatements: [
        "Finds the sentence whose tone breaks a passage's established style and revises it to match",
        "Maintains a chosen tone, such as serious or playful, across their own full piece",
      ],
    },
    {
      id: "ccss-writing.6.L.3",
      title: "Shape style choices into one effect",
      description:
        "I can combine varied sentences and a steady tone so my language serves the piece's purpose.",
      subject: "writing",
      gradeBand: "6",
      frameworkRefs: [{ framework: "CCSS-ELA", code: "L.6.3" }],
      prerequisites: ["ccss-writing.6.L.3a", "ccss-writing.6.L.3b"],
      subDomain: "sentence-construction",
      universeRefs: ["u.writing.ccss.l-6-3"],
      evidenceStatements: [
        "Revises a draft for sentence variety and tone consistency together, keeping the purpose in view",
        "Carries a language observation from reading or listening into a deliberate choice in their own writing",
      ],
    },

    // Argument writing — W.6.1 and its lettered parts. Grade 6 is where
    // opinion writing becomes ARGUMENT: claims, evidence, credibility.
    {
      id: "ccss-writing.6.W.1a",
      title: "Stake your claim and arrange your case",
      description:
        "I can introduce a claim and lay out my reasons and evidence in an order a reader can follow.",
      subject: "writing",
      gradeBand: "6",
      frameworkRefs: [{ framework: "CCSS-ELA", code: "W.6.1a" }],
      prerequisites: ["ccss-writing.4.W.1a"],
      subDomain: "opinion-argument",
      universeRefs: ["u.writing.ccss.w-6-1a"],
      evidenceStatements: [
        "Introduces a claim, as distinct from a personal preference, and organizes the supporting reasons and evidence clearly",
        "Orders reasons and evidence so each builds on what came before",
      ],
    },
    {
      id: "ccss-writing.6.W.1b",
      title: "Support claims from credible sources",
      description:
        "I can back a claim with clear reasons and evidence that comes from sources worth trusting.",
      subject: "writing",
      gradeBand: "6",
      frameworkRefs: [{ framework: "CCSS-ELA", code: "W.6.1b" }],
      prerequisites: ["ccss-writing.4.W.1b", "ccss-writing.5.W.8"],
      subDomain: "opinion-argument",
      universeRefs: ["u.writing.ccss.w-6-1b"],
      evidenceStatements: [
        "Supports each claim with reasons and relevant evidence drawn from credible sources",
        "Shows understanding of the topic or text by explaining how the evidence bears on the claim",
      ],
    },
    {
      id: "ccss-writing.6.W.1c",
      title: "Make the claim-reason wiring visible",
      description:
        "I can use words, phrases, and clauses that show exactly how my claims and reasons connect.",
      subject: "writing",
      gradeBand: "6",
      frameworkRefs: [{ framework: "CCSS-ELA", code: "W.6.1c" }],
      prerequisites: ["ccss-writing.5.W.1c"],
      subDomain: "opinion-argument",
      universeRefs: ["u.writing.ccss.w-6-1c"],
      evidenceStatements: [
        "Clarifies the relationships among claims and reasons with connecting words, phrases, and clauses",
        "Repairs a passage where the logical connection between a claim and its reason is left implicit",
      ],
    },
    {
      id: "ccss-writing.6.W.1d",
      title: "Establish a formal arguing voice",
      description:
        "I can write my argument in a formal style, without slang, contractions overload, or chatty asides.",
      subject: "writing",
      gradeBand: "6",
      frameworkRefs: [{ framework: "CCSS-ELA", code: "W.6.1d" }],
      prerequisites: ["ccss-writing.4.L.3c"],
      subDomain: "opinion-argument",
      universeRefs: ["u.writing.ccss.w-6-1d"],
      evidenceStatements: [
        "Drafts an argument free of slang, text-speak, and direct chat with the reader, keeping the register even from first claim to last",
        "Revises informal wording, such as slang or chatty asides, into formal equivalents",
      ],
    },
    {
      id: "ccss-writing.6.W.1e",
      title: "Conclude what the argument earned",
      description:
        "I can end an argument with a conclusion that follows from the claims and evidence I gave.",
      subject: "writing",
      gradeBand: "6",
      frameworkRefs: [{ framework: "CCSS-ELA", code: "W.6.1e" }],
      prerequisites: ["ccss-writing.5.W.1d"],
      subDomain: "opinion-argument",
      universeRefs: ["u.writing.ccss.w-6-1e"],
      evidenceStatements: [
        "Writes a concluding statement or section that follows from the argument presented",
        "Rejects or revises a conclusion that introduces claims the argument never made",
      ],
    },
    {
      id: "ccss-writing.6.W.1",
      title: "Argue with claims, evidence, and discipline",
      description:
        "I can write a complete argument whose claims, credible evidence, connections, style, and ending hold together.",
      subject: "writing",
      gradeBand: "6",
      frameworkRefs: [{ framework: "CCSS-ELA", code: "W.6.1" }],
      prerequisites: [
        "ccss-writing.6.W.1a",
        "ccss-writing.6.W.1b",
        "ccss-writing.6.W.1c",
        "ccss-writing.6.W.1d",
        "ccss-writing.6.W.1e",
      ],
      subDomain: "opinion-argument",
      universeRefs: ["u.writing.ccss.w-6-1"],
      evidenceStatements: [
        "Produces a complete written argument supporting claims with clear reasons and relevant evidence",
        "Sustains the formal style and logical thread from introduction to conclusion",
      ],
    },

    // Informative writing — W.6.2 lettered parts a, c, d, e, f (new
    // skills; the attested ccss-writing.6.W.2 parent honestly covers the
    // umbrella and letter b — see the SME sheet).
    {
      id: "ccss-writing.6.W.2a",
      title: "Organize by the strategy the topic needs",
      description:
        "I can structure an informative piece by definition, classification, comparison, or cause and effect.",
      subject: "writing",
      gradeBand: "6",
      frameworkRefs: [{ framework: "CCSS-ELA", code: "W.6.2a" }],
      prerequisites: ["ccss-writing.5.W.2a"],
      subDomain: "informative",
      universeRefs: ["u.writing.ccss.w-6-2a"],
      evidenceStatements: [
        "Chooses an organizing strategy, such as classification or cause-effect, that fits the topic, and structures the piece with it",
        "Adds headings, graphics, or multimedia where they aid comprehension",
      ],
    },
    {
      id: "ccss-writing.6.W.2c",
      title: "Signal how concepts relate",
      description:
        "I can choose transitions that tell the reader whether ideas contrast, continue, or cause each other.",
      subject: "writing",
      gradeBand: "6",
      frameworkRefs: [{ framework: "CCSS-ELA", code: "W.6.2c" }],
      prerequisites: ["ccss-writing.5.W.2c"],
      subDomain: "informative",
      universeRefs: ["u.writing.ccss.w-6-2c"],
      evidenceStatements: [
        "Uses appropriate transitions to clarify the relationships among ideas and concepts",
        "Replaces a generic connector with one that names the actual relation, such as 'as a result' for causation",
      ],
    },
    {
      id: "ccss-writing.6.W.2d",
      title: "Speak the discipline's language",
      description:
        "I can explain a topic in precise wording and the vocabulary its field actually uses.",
      subject: "writing",
      gradeBand: "6",
      frameworkRefs: [{ framework: "CCSS-ELA", code: "W.6.2d" }],
      prerequisites: ["ccss-writing.5.W.2d"],
      subDomain: "informative",
      universeRefs: ["u.writing.ccss.w-6-2d"],
      evidenceStatements: [
        "Uses precise language and domain-specific vocabulary accurately while informing or explaining",
        "Chooses the technical term over the loose everyday word where the discipline expects it",
      ],
    },
    {
      id: "ccss-writing.6.W.2e",
      title: "Keep your teaching voice formal",
      description:
        "I can hold an even, formal teaching tone through an informative piece, without drifting casual.",
      subject: "writing",
      gradeBand: "6",
      frameworkRefs: [{ framework: "CCSS-ELA", code: "W.6.2e" }],
      prerequisites: ["ccss-writing.4.L.3c"],
      subDomain: "informative",
      universeRefs: ["u.writing.ccss.w-6-2e"],
      evidenceStatements: [
        "Writes an explanation in a neutral, impersonal register, with no jokes, personal opinions, or asides breaking the teaching voice",
        "Spots and revises spots where the explanation drifts into casual or opinionated wording",
      ],
    },
    {
      id: "ccss-writing.6.W.2f",
      title: "Let the ending follow the explanation",
      description:
        "I can close an informative piece with a conclusion that grows out of what I explained.",
      subject: "writing",
      gradeBand: "6",
      frameworkRefs: [{ framework: "CCSS-ELA", code: "W.6.2f" }],
      prerequisites: ["ccss-writing.5.W.2e"],
      subDomain: "informative",
      universeRefs: ["u.writing.ccss.w-6-2f"],
      evidenceStatements: [
        "Writes a concluding statement or section that follows from the information or explanation presented",
        "Distinguishes an earned conclusion from one that merely repeats the introduction",
      ],
    },
    {
      // Whole-piece integration for the w-6-2 umbrella (adversarial-review
      // follow-up): the attested ccss-writing.6.W.2 parent teaches
      // source-based development (letter b), while this skill integrates
      // letters a and c-f into authoring the complete grade-6
      // informative piece, in symmetry with the grade-5/7 composition
      // skills.
      id: "ccss-writing.6.W.2.whole-piece",
      title: "Deliver a grade-six explanation whole",
      description:
        "I can run one organizing strategy, clear transitions, exact terms, and a formal voice through a single finished explanation.",
      subject: "writing",
      gradeBand: "6",
      frameworkRefs: [{ framework: "CCSS-ELA", code: "W.6.2" }],
      prerequisites: [
        "ccss-writing.6.W.2a",
        "ccss-writing.6.W.2c",
        "ccss-writing.6.W.2d",
        "ccss-writing.6.W.2e",
        "ccss-writing.6.W.2f",
      ],
      subDomain: "informative",
      universeRefs: ["u.writing.ccss.w-6-2"],
      evidenceStatements: [
        "Writes an informative piece in which the chosen organizing strategy, transitions, domain vocabulary, formal style, and conclusion each do their job in the same draft",
        "Diagnoses which craft element a flawed explanation is missing and supplies it",
      ],
    },

    // Narrative writing — W.6.3 and its lettered parts.
    {
      id: "ccss-writing.6.W.3a",
      title: "Hook the reader, then hand them the map",
      description:
        "I can open a story with a hook, establish its context and narrator, and order events logically.",
      subject: "writing",
      gradeBand: "6",
      frameworkRefs: [{ framework: "CCSS-ELA", code: "W.6.3a" }],
      prerequisites: ["ccss-writing.5.W.3a"],
      subDomain: "narrative",
      universeRefs: ["u.writing.ccss.w-6-3a"],
      evidenceStatements: [
        "Engages and orients the reader by establishing a context and introducing a narrator or characters",
        "Organizes an event sequence that unfolds naturally and logically from the opening",
      ],
    },
    {
      id: "ccss-writing.6.W.3b",
      title: "Grow characters, not just events",
      description:
        "I can use dialogue, pacing, and description to develop the people in my story as well as its plot.",
      subject: "writing",
      gradeBand: "6",
      frameworkRefs: [{ framework: "CCSS-ELA", code: "W.6.3b" }],
      prerequisites: ["ccss-writing.5.W.3b"],
      subDomain: "narrative",
      universeRefs: ["u.writing.ccss.w-6-3b"],
      evidenceStatements: [
        "Develops experiences, events, and characters using dialogue, pacing, and description together",
        "Shows a character changing or revealing themselves through a developed scene",
      ],
    },
    {
      id: "ccss-writing.6.W.3c",
      title: "Signal the jumps in time and place",
      description:
        "I can use varied transitions to mark sequence and alert readers when the time frame or setting shifts.",
      subject: "writing",
      gradeBand: "6",
      frameworkRefs: [{ framework: "CCSS-ELA", code: "W.6.3c" }],
      prerequisites: ["ccss-writing.5.W.3c"],
      subDomain: "narrative",
      universeRefs: ["u.writing.ccss.w-6-3c"],
      evidenceStatements: [
        "Uses a variety of transition words, phrases, and clauses to convey sequence and signal shifts in time frame or setting",
        "Inserts the transition that makes a confusing scene change readable",
      ],
    },
    {
      id: "ccss-writing.6.W.3d",
      title: "Choose details that are relevant, not just vivid",
      description:
        "I can pick precise words and sensory details that matter to the story, and cut ones that do not.",
      subject: "writing",
      gradeBand: "6",
      frameworkRefs: [{ framework: "CCSS-ELA", code: "W.6.3d" }],
      prerequisites: ["ccss-writing.5.W.3d"],
      subDomain: "narrative",
      universeRefs: ["u.writing.ccss.w-6-3d"],
      evidenceStatements: [
        "Conveys experiences with precise words, relevant descriptive details, and sensory language",
        "Judges which of two vivid details is relevant to the scene's purpose and keeps that one",
      ],
    },
    {
      id: "ccss-writing.6.W.3e",
      title: "Close the arc you opened",
      description:
        "I can end a story with a conclusion that completes the experiences the narrative built.",
      subject: "writing",
      gradeBand: "6",
      frameworkRefs: [{ framework: "CCSS-ELA", code: "W.6.3e" }],
      prerequisites: ["ccss-writing.5.W.3e"],
      subDomain: "narrative",
      universeRefs: ["u.writing.ccss.w-6-3e"],
      evidenceStatements: [
        "Writes a conclusion that follows from the narrated experiences or events",
        "Revises an abrupt stop into an ending that completes the story's arc",
      ],
    },
    {
      id: "ccss-writing.6.W.3",
      title: "Structure a narrative like a storyteller",
      description:
        "I can write a story whose hook, developed characters, signaled shifts, and ending form one structure.",
      subject: "writing",
      gradeBand: "6",
      frameworkRefs: [{ framework: "CCSS-ELA", code: "W.6.3" }],
      prerequisites: [
        "ccss-writing.6.W.3a",
        "ccss-writing.6.W.3b",
        "ccss-writing.6.W.3c",
        "ccss-writing.6.W.3d",
        "ccss-writing.6.W.3e",
      ],
      subDomain: "narrative",
      universeRefs: ["u.writing.ccss.w-6-3"],
      evidenceStatements: [
        "Produces a complete real or imagined narrative with effective technique, relevant details, and well-structured event sequences",
        "Keeps character development and plot structure supporting each other throughout",
      ],
    },

    // Production, technology, research — W.6 codes.
    {
      id: "ccss-writing.6.W.4",
      title: "Make development, organization, and style agree",
      description:
        "I can produce writing where what I say, how I order it, and how it sounds all fit the assignment.",
      subject: "writing",
      gradeBand: "6",
      frameworkRefs: [{ framework: "CCSS-ELA", code: "W.6.4" }],
      prerequisites: ["ccss-writing.5.W.4"],
      subDomain: "revision",
      universeRefs: ["u.writing.ccss.w-6-4"],
      evidenceStatements: [
        "Produces clear, coherent writing whose development, organization, and style are appropriate to task, purpose, and audience",
        "Adjusts style as well as structure when the purpose or audience changes",
      ],
    },
    {
      id: "ccss-writing.6.W.5",
      title: "Drive your own revision cycle",
      description:
        "I can improve a piece through planning, revising, editing, or a fresh approach, using guidance when I need it.",
      subject: "writing",
      gradeBand: "6",
      frameworkRefs: [{ framework: "CCSS-ELA", code: "W.6.5" }],
      prerequisites: ["ccss-writing.5.W.5"],
      subDomain: "revision",
      universeRefs: ["u.writing.ccss.w-6-5"],
      evidenceStatements: [
        "Improves a draft through planning, revising, editing, rewriting, or trying a new approach, with only some guidance",
        "Chooses which improvement strategy a specific draft needs and shows the result",
      ],
    },
    {
      id: "ccss-writing.6.W.6",
      title: "Publish three keyboard-fluent pages",
      description:
        "I can draft long pieces straight at the keyboard, put them online, and build on my teammates' changes.",
      subject: "writing",
      gradeBand: "6",
      frameworkRefs: [{ framework: "CCSS-ELA", code: "W.6.6" }],
      prerequisites: ["ccss-writing.5.W.6"],
      subDomain: "revision",
      universeRefs: ["u.writing.ccss.w-6-6"],
      evidenceStatements: [
        "Produces and publishes writing with technology, demonstrating command of keyboarding or an equivalent accessible input across three or more pages in a sitting",
        "Collaborates with others through the shared tool, incorporating or responding to changes",
      ],
    },
    {
      id: "ccss-writing.6.W.7",
      title: "Let the question steer the search",
      description:
        "I can run a research project that answers a question, pulling several sources and refocusing when needed.",
      subject: "writing",
      gradeBand: "6",
      frameworkRefs: [{ framework: "CCSS-ELA", code: "W.6.7" }],
      prerequisites: ["ccss-writing.5.W.7"],
      subDomain: "research",
      universeRefs: ["u.writing.ccss.w-6-7"],
      evidenceStatements: [
        "Conducts a short research project that answers a stated question using several sources",
        "Refocuses the inquiry when findings warrant, and shows how the focus changed",
      ],
    },
    {
      id: "ccss-writing.6.W.8",
      title: "Vet sources and borrow honestly",
      description:
        "I can judge whether a source is credible, then quote or paraphrase it without plagiarizing, with credit.",
      subject: "writing",
      gradeBand: "6",
      frameworkRefs: [{ framework: "CCSS-ELA", code: "W.6.8" }],
      prerequisites: ["ccss-writing.5.W.8"],
      subDomain: "research",
      universeRefs: ["u.writing.ccss.w-6-8"],
      evidenceStatements: [
        "Assesses the credibility of print and digital sources before using them",
        "Quotes or paraphrases others' work without plagiarizing and provides basic bibliographic information for sources",
      ],
    },
    {
      id: "ccss-writing.6.W.9a",
      title: "Bring grade-six literary lenses to your writing",
      description:
        "I can apply what I learned about analyzing stories, dramas, and poems when I write about them.",
      subject: "writing",
      gradeBand: "6",
      frameworkRefs: [{ framework: "CCSS-ELA", code: "W.6.9a" }],
      prerequisites: ["ccss-writing.5.W.9a"],
      subDomain: "research",
      universeRefs: ["u.writing.ccss.w-6-9a"],
      evidenceStatements: [
        "Writes about literature applying grade-6 analysis, such as comparing texts in different genres on a similar theme",
        "Anchors each analytic point in cited details from the literary text",
      ],
      // Depends on grade-6 reading-standards skills in the attested ELA
      // graphs; chains in-graph from the grade-5 analysis skill.
    },
    {
      id: "ccss-writing.6.W.9b",
      title: "Bring nonfiction lenses to your writing",
      description:
        "I can apply what I learned about literary nonfiction, like tracing an argument, when I write about it.",
      subject: "writing",
      gradeBand: "6",
      frameworkRefs: [{ framework: "CCSS-ELA", code: "W.6.9b" }],
      prerequisites: ["ccss-writing.5.W.9b"],
      subDomain: "research",
      universeRefs: ["u.writing.ccss.w-6-9b"],
      evidenceStatements: [
        "Writes about literary nonfiction applying grade-6 analysis, such as tracing and evaluating an author's argument and specific claims",
        "Distinguishes claims the author supports with evidence from claims that lack it, citing the text",
      ],
    },
    {
      id: "ccss-writing.6.W.10",
      title: "Sustain a writer's workload",
      description:
        "I can move long research-and-revision pieces forward while producing short pieces on schedule.",
      subject: "writing",
      gradeBand: "6",
      frameworkRefs: [{ framework: "CCSS-ELA", code: "W.6.10" }],
      prerequisites: ["ccss-writing.6.W.1", "ccss-writing.6.W.3", "ccss-writing.6.W.4"],
      subDomain: "revision",
      universeRefs: ["u.writing.ccss.w-6-10"],
      evidenceStatements: [
        "Writes routinely over extended time frames, with cycles of research, reflection, and revision",
        "Writes routinely in single sittings for a range of discipline-specific tasks, purposes, and audiences, at the learner's own pace",
      ],
    },

    // ---- Grade 7 ----
    // Sentence construction — L.7.1 lettered parts, then the umbrella.
    {
      id: "ccss-writing.7.L.1a",
      title: "Know your phrases from your clauses",
      description:
        "I can explain the difference between a phrase and a clause and what each is doing in a sentence.",
      subject: "writing",
      gradeBand: "7",
      frameworkRefs: [{ framework: "CCSS-ELA", code: "L.7.1a" }],
      prerequisites: ["ccss-writing.5.L.1a"],
      subDomain: "sentence-construction",
      universeRefs: ["u.writing.ccss.l-7-1a"],
      evidenceStatements: [
        "Identifies the phrases and clauses in a sentence and classifies each as phrase or clause",
        "Explains or shows the specific function a given phrase or clause performs in that sentence",
      ],
    },
    {
      id: "ccss-writing.7.L.1b",
      title: "Pick the sentence shape that fits the logic",
      description:
        "I can choose a simple, compound, complex, or compound-complex sentence to match how my ideas relate.",
      subject: "writing",
      gradeBand: "7",
      frameworkRefs: [{ framework: "CCSS-ELA", code: "L.7.1b" }],
      prerequisites: ["ccss-writing.3.L.1i"],
      subDomain: "sentence-construction",
      universeRefs: ["u.writing.ccss.l-7-1b"],
      evidenceStatements: [
        "Writes all four sentence types, including compound-complex, about one topic",
        "Chooses the sentence type that signals a stated relationship between ideas, such as subordinating a lesser idea",
      ],
    },
    {
      id: "ccss-writing.7.L.1c",
      title: "Rescue the dangling modifier",
      description:
        "I can place descriptive phrases next to what they describe, and fix ones left dangling.",
      subject: "writing",
      gradeBand: "7",
      frameworkRefs: [{ framework: "CCSS-ELA", code: "L.7.1c" }],
      prerequisites: ["ccss-writing.7.L.1a"],
      subDomain: "sentence-construction",
      universeRefs: ["u.writing.ccss.l-7-1c"],
      evidenceStatements: [
        "Identifies misplaced and dangling modifiers and the unintended meanings they create",
        "Repairs each one by moving the modifier or supplying the missing subject",
      ],
    },
    {
      id: "ccss-writing.7.L.1",
      title: "Engineer sentences at the clause level",
      description:
        "I can build sentences from phrases and clauses deliberately, with every modifier anchored.",
      subject: "writing",
      gradeBand: "7",
      frameworkRefs: [{ framework: "CCSS-ELA", code: "L.7.1" }],
      prerequisites: ["ccss-writing.7.L.1b", "ccss-writing.7.L.1c"],
      subDomain: "sentence-construction",
      universeRefs: ["u.writing.ccss.l-7-1"],
      evidenceStatements: [
        "Writes a passage mixing the four sentence types with modifiers correctly placed",
        "Edits a flawed passage for sentence-structure choice and modifier placement together",
      ],
    },

    // Sentence construction — L.7.2 lettered parts, then the umbrella.
    {
      id: "ccss-writing.7.L.2a",
      title: "Comma the adjectives that could swap places",
      description:
        "I can put a comma between adjectives that both describe the noun equally, and leave it out otherwise.",
      subject: "writing",
      gradeBand: "7",
      frameworkRefs: [{ framework: "CCSS-ELA", code: "L.7.2a" }],
      prerequisites: ["ccss-writing.4.L.1d"],
      subDomain: "sentence-construction",
      universeRefs: ["u.writing.ccss.l-7-2a"],
      evidenceStatements: [
        "Places a comma between coordinate adjectives, as in 'a fascinating, enjoyable movie', and omits it for cumulative ones like 'old green shirt'",
        "Uses the swap or and test to decide whether two adjectives are coordinate",
      ],
    },
    {
      id: "ccss-writing.7.L.2b",
      title: "Spell the hard academic words too",
      description:
        "I can spell the longer, affixed words of grade-seven reading and writing correctly.",
      subject: "writing",
      gradeBand: "7",
      frameworkRefs: [{ framework: "CCSS-ELA", code: "L.7.2b" }],
      prerequisites: ["ccss-writing.6.L.2b"],
      subDomain: "sentence-construction",
      universeRefs: ["u.writing.ccss.l-7-2b"],
      evidenceStatements: [
        "Spells grade-level academic and content words, including commonly misspelled and affixed forms, correctly in final drafts",
        "Keeps a personal list of troublesome words and shows them resolved in later work",
      ],
    },
    {
      id: "ccss-writing.7.L.2",
      title: "Finish with grade-seven mechanics",
      description:
        "I can hand in work whose adjective commas and spelling hold up under a reader's eye.",
      subject: "writing",
      gradeBand: "7",
      frameworkRefs: [{ framework: "CCSS-ELA", code: "L.7.2" }],
      prerequisites: ["ccss-writing.7.L.2a", "ccss-writing.7.L.2b"],
      subDomain: "sentence-construction",
      universeRefs: ["u.writing.ccss.l-7-2"],
      evidenceStatements: [
        "Applies capitalization, punctuation, and spelling conventions, including coordinate-adjective commas, across a finished piece",
        "Catches most seeded mechanics errors in a provided passage in one editing pass",
      ],
    },

    // Sentence construction — L.7.3 lettered part, then the umbrella.
    {
      id: "ccss-writing.7.L.3a",
      title: "Cut the words that earn nothing",
      description:
        "I can say things precisely and concisely, trimming wordiness and repeats from my sentences.",
      subject: "writing",
      gradeBand: "7",
      frameworkRefs: [{ framework: "CCSS-ELA", code: "L.7.3a" }],
      prerequisites: ["ccss-writing.6.L.3a"],
      subDomain: "sentence-construction",
      universeRefs: ["u.writing.ccss.l-7-3a"],
      evidenceStatements: [
        "Trims wordy or redundant sentences so they state the idea precisely and concisely",
        "Identifies the redundant phrase in a sentence, such as 'end result' or 'each and every', and removes it",
      ],
    },
    {
      id: "ccss-writing.7.L.3",
      title: "Edit for economy of language",
      description:
        "I can apply precision and concision choices across a whole piece, not just in single sentences.",
      subject: "writing",
      gradeBand: "7",
      frameworkRefs: [{ framework: "CCSS-ELA", code: "L.7.3" }],
      prerequisites: ["ccss-writing.7.L.3a"],
      subDomain: "sentence-construction",
      universeRefs: ["u.writing.ccss.l-7-3"],
      evidenceStatements: [
        "Revises a full draft for wordiness and redundancy, reducing length without losing meaning",
        "Shows a before-and-after pair and names what the trim gained",
      ],
    },

    // Argument writing — W.7.1 lettered parts b-e (new skills; the
    // attested ccss-writing.7.W.1 parent honestly covers the umbrella
    // and letter a — see the SME sheet's parent-standard decisions).
    {
      id: "ccss-writing.7.W.1b",
      title: "Reason logically from accurate sources",
      description:
        "I can support claims with logical reasoning and evidence from sources that are accurate and credible.",
      subject: "writing",
      gradeBand: "7",
      frameworkRefs: [{ framework: "CCSS-ELA", code: "W.7.1b" }],
      prerequisites: ["ccss-writing.6.W.1b"],
      subDomain: "opinion-argument",
      universeRefs: ["u.writing.ccss.w-7-1b"],
      evidenceStatements: [
        "Supports claims with logical reasoning and relevant evidence from accurate, credible sources",
        "Demonstrates understanding of the topic by explaining why the chosen evidence is strong, not just present",
      ],
    },
    {
      id: "ccss-writing.7.W.1c",
      title: "Weave claims, reasons, and evidence into one fabric",
      description:
        "I can use connecting words and clauses to create cohesion across my whole argument.",
      subject: "writing",
      gradeBand: "7",
      frameworkRefs: [{ framework: "CCSS-ELA", code: "W.7.1c" }],
      prerequisites: ["ccss-writing.6.W.1c"],
      subDomain: "opinion-argument",
      universeRefs: ["u.writing.ccss.w-7-1c"],
      evidenceStatements: [
        "Uses words, phrases, and clauses to create cohesion and clarify the relationships among claims, reasons, and evidence",
        "Connects a counterclaim back to the main claim so the reader can follow the exchange",
      ],
    },
    {
      id: "ccss-writing.7.W.1d",
      title: "Stay formal while you disagree",
      description:
        "I can keep a respectful, formal tone even where my argument pushes against other views.",
      subject: "writing",
      gradeBand: "7",
      frameworkRefs: [{ framework: "CCSS-ELA", code: "W.7.1d" }],
      prerequisites: ["ccss-writing.6.W.1d"],
      subDomain: "opinion-argument",
      universeRefs: ["u.writing.ccss.w-7-1d"],
      evidenceStatements: [
        "Keeps the same measured register when rebutting an opposing view as when stating their own, with the rebuttal free of loaded or dismissive wording",
        "Rewrites dismissive or mocking treatment of an opposing view into respectful, formal counterargument",
      ],
    },
    {
      id: "ccss-writing.7.W.1e",
      title: "Conclude so the argument lands harder",
      description:
        "I can write an ending that both follows from my argument and strengthens its force.",
      subject: "writing",
      gradeBand: "7",
      frameworkRefs: [{ framework: "CCSS-ELA", code: "W.7.1e" }],
      prerequisites: ["ccss-writing.6.W.1e"],
      subDomain: "opinion-argument",
      universeRefs: ["u.writing.ccss.w-7-1e"],
      evidenceStatements: [
        "Writes a concluding statement or section that follows from and supports the argument presented",
        "Shows how the conclusion adds support, such as answering the counterclaim or extending the stakes, rather than only restating",
      ],
    },
    {
      // Whole-piece integration for the w-7-1 umbrella (adversarial-review
      // follow-up): the attested ccss-writing.7.W.1 parent carries the
      // claims-and-counterclaims opening (letter a), while this skill
      // integrates letters b-e into authoring the complete grade-7
      // argument, in symmetry with the grade-6/8 composition skills.
      id: "ccss-writing.7.W.1.whole-piece",
      title: "Carry a whole argument from claim to close",
      description:
        "I can join sourced reasoning, cohesion, formality, and a supporting close into one finished argument.",
      subject: "writing",
      gradeBand: "7",
      frameworkRefs: [{ framework: "CCSS-ELA", code: "W.7.1" }],
      prerequisites: [
        "ccss-writing.7.W.1b",
        "ccss-writing.7.W.1c",
        "ccss-writing.7.W.1d",
        "ccss-writing.7.W.1e",
      ],
      subDomain: "opinion-argument",
      universeRefs: ["u.writing.ccss.w-7-1"],
      evidenceStatements: [
        "Produces an argument whose acknowledged counterclaims, sourced reasoning, formal register, and supporting conclusion operate as one case",
        "Identifies the weakest element of a provided argument draft and strengthens it without breaking the others",
      ],
    },

    // Informative writing — W.7.2 and its lettered parts.
    {
      id: "ccss-writing.7.W.2a",
      title: "Preview what the piece will cover",
      description:
        "I can open an informative piece by previewing what is coming and organizing it by a clear strategy.",
      subject: "writing",
      gradeBand: "7",
      frameworkRefs: [{ framework: "CCSS-ELA", code: "W.7.2a" }],
      prerequisites: ["ccss-writing.6.W.2a"],
      subDomain: "informative",
      universeRefs: ["u.writing.ccss.w-7-2a"],
      evidenceStatements: [
        "Introduces a topic clearly, previewing what is to follow",
        "Organizes ideas using strategies such as definition, classification, comparison/contrast, and cause/effect, with formatting and graphics where useful",
      ],
    },
    {
      id: "ccss-writing.7.W.2b",
      title: "Develop every section with chosen evidence",
      description:
        "I can back each part of an explanation with the relevant facts, examples, and quotations it needs.",
      subject: "writing",
      gradeBand: "7",
      frameworkRefs: [{ framework: "CCSS-ELA", code: "W.7.2b" }],
      prerequisites: ["ccss-writing.5.W.2b"],
      subDomain: "informative",
      universeRefs: ["u.writing.ccss.w-7-2b"],
      evidenceStatements: [
        "Develops the topic with relevant facts, definitions, concrete details, quotations, and examples, section by section",
        "Rejects available but irrelevant information, keeping only what develops the section's idea",
      ],
    },
    {
      id: "ccss-writing.7.W.2c",
      title: "Use transitions as the piece's connective tissue",
      description:
        "I can choose transitions that both bind the piece together and spell out how its concepts relate.",
      subject: "writing",
      gradeBand: "7",
      frameworkRefs: [{ framework: "CCSS-ELA", code: "W.7.2c" }],
      prerequisites: ["ccss-writing.6.W.2c"],
      subDomain: "informative",
      universeRefs: ["u.writing.ccss.w-7-2c"],
      evidenceStatements: [
        "Chooses, for each paragraph seam in an explanation, a transition that names the relation being crossed, such as contrast, cause, or example",
        "Audits a draft's transitions and upgrades those that connect without clarifying",
      ],
    },
    {
      id: "ccss-writing.7.W.2d",
      title: "Keep technical wording exact under pressure",
      description:
        "I can explain complex ideas without letting my precise, subject-specific wording slip.",
      subject: "writing",
      gradeBand: "7",
      frameworkRefs: [{ framework: "CCSS-ELA", code: "W.7.2d" }],
      prerequisites: ["ccss-writing.6.W.2d"],
      subDomain: "informative",
      universeRefs: ["u.writing.ccss.w-7-2d"],
      evidenceStatements: [
        "Uses precise language and domain-specific vocabulary to inform about or explain the topic, even in its most complex sections",
        "Finds where a draft's technical wording went vague under complexity and restores precision",
      ],
    },
    {
      id: "ccss-writing.7.W.2e",
      title: "Carry formality through every element",
      description:
        "I can hold the formal style of an explanation through its headings, captions, and asides too.",
      subject: "writing",
      gradeBand: "7",
      frameworkRefs: [{ framework: "CCSS-ELA", code: "W.7.2e" }],
      prerequisites: ["ccss-writing.6.W.2e"],
      subDomain: "informative",
      universeRefs: ["u.writing.ccss.w-7-2e"],
      evidenceStatements: [
        "Writes headings, captions, and asides in the same register as the body text, so no element of the piece reads casual",
        "Normalizes a draft whose body is formal but whose titles or asides slip casual",
      ],
    },
    {
      id: "ccss-writing.7.W.2f",
      title: "Make the conclusion do supporting work",
      description:
        "I can end an explanation with a conclusion that follows from it and reinforces its main idea.",
      subject: "writing",
      gradeBand: "7",
      frameworkRefs: [{ framework: "CCSS-ELA", code: "W.7.2f" }],
      prerequisites: ["ccss-writing.6.W.2f"],
      subDomain: "informative",
      universeRefs: ["u.writing.ccss.w-7-2f"],
      evidenceStatements: [
        "Ends an explanation with a closing section that restates its central idea in new words and adds one reason the idea matters",
        "Strengthens an ending so it reinforces the explanation's central idea rather than trailing off",
      ],
    },
    {
      id: "ccss-writing.7.W.2",
      title: "Analyze a topic, then explain it whole",
      description:
        "I can select, organize, and analyze content to explain a topic through one coherent piece.",
      subject: "writing",
      gradeBand: "7",
      frameworkRefs: [{ framework: "CCSS-ELA", code: "W.7.2" }],
      prerequisites: [
        "ccss-writing.7.W.2a",
        "ccss-writing.7.W.2b",
        "ccss-writing.7.W.2c",
        "ccss-writing.7.W.2d",
        "ccss-writing.7.W.2e",
        "ccss-writing.7.W.2f",
      ],
      subDomain: "informative",
      universeRefs: ["u.writing.ccss.w-7-2"],
      evidenceStatements: [
        "Produces a complete informative piece that examines a topic through selected, organized, and analyzed content",
        "Sustains preview, development, cohesion, precision, and formality as one system across the piece",
      ],
    },

    // Narrative writing — W.7.3 and its lettered parts.
    {
      id: "ccss-writing.7.W.3a",
      title: "Establish a point of view on the events",
      description:
        "I can open a story that sets its context, fixes who sees the events, and orders them logically.",
      subject: "writing",
      gradeBand: "7",
      frameworkRefs: [{ framework: "CCSS-ELA", code: "W.7.3a" }],
      prerequisites: ["ccss-writing.6.W.3a"],
      subDomain: "narrative",
      universeRefs: ["u.writing.ccss.w-7-3a"],
      evidenceStatements: [
        "Engages and orients the reader by establishing a context and point of view and introducing a narrator or characters",
        "Keeps the chosen point of view consistent while the event sequence unfolds logically",
      ],
    },
    {
      id: "ccss-writing.7.W.3b",
      title: "Deploy technique where the story needs it",
      description:
        "I can decide which moments need dialogue, which need pacing changes, and which need description.",
      subject: "writing",
      gradeBand: "7",
      frameworkRefs: [{ framework: "CCSS-ELA", code: "W.7.3b" }],
      prerequisites: ["ccss-writing.6.W.3b"],
      subDomain: "narrative",
      universeRefs: ["u.writing.ccss.w-7-3b"],
      evidenceStatements: [
        "Uses dialogue, pacing, and description deliberately, matching the technique to what each scene requires",
        "Justifies or shows a technique choice, such as slowing pace at the turning point",
      ],
    },
    {
      id: "ccss-writing.7.W.3c",
      title: "Keep a layered timeline readable",
      description:
        "I can use varied transitions so readers follow sequence even through flashbacks or setting changes.",
      subject: "writing",
      gradeBand: "7",
      frameworkRefs: [{ framework: "CCSS-ELA", code: "W.7.3c" }],
      prerequisites: ["ccss-writing.6.W.3c"],
      subDomain: "narrative",
      universeRefs: ["u.writing.ccss.w-7-3c"],
      evidenceStatements: [
        "Given a draft whose scenes jump between two time frames, marks each jump with a different transition so a peer can retell the events in order",
        "Makes a nonlinear passage, such as a flashback, readable through its transitions",
      ],
    },
    {
      id: "ccss-writing.7.W.3d",
      title: "Write action a reader can feel",
      description:
        "I can write a scene so the reader sees the movement and feels what it was like to be there.",
      subject: "writing",
      gradeBand: "7",
      frameworkRefs: [{ framework: "CCSS-ELA", code: "W.7.3d" }],
      prerequisites: ["ccss-writing.6.W.3d"],
      subDomain: "narrative",
      universeRefs: ["u.writing.ccss.w-7-3d"],
      evidenceStatements: [
        "Captures the action of a scene with precise words and phrases, relevant descriptive details, and sensory language",
        "Revises a flat action passage so the movement and sensation come through",
      ],
    },
    {
      id: "ccss-writing.7.W.3e",
      title: "End with reflection, not just resolution",
      description:
        "I can close a story with an ending that follows from events and looks back on what they meant.",
      subject: "writing",
      gradeBand: "7",
      frameworkRefs: [{ framework: "CCSS-ELA", code: "W.7.3e" }],
      prerequisites: ["ccss-writing.6.W.3e"],
      subDomain: "narrative",
      universeRefs: ["u.writing.ccss.w-7-3e"],
      evidenceStatements: [
        "Writes a conclusion that follows from and reflects on the narrated experiences or events",
        "Adds a reflective beat to a plot-only ending so the story says what it meant",
      ],
    },
    {
      id: "ccss-writing.7.W.3",
      title: "Command a narrative's point of view and shape",
      description:
        "I can write a story whose viewpoint, techniques, layered timeline, and reflective close cohere.",
      subject: "writing",
      gradeBand: "7",
      frameworkRefs: [{ framework: "CCSS-ELA", code: "W.7.3" }],
      prerequisites: [
        "ccss-writing.7.W.3a",
        "ccss-writing.7.W.3b",
        "ccss-writing.7.W.3c",
        "ccss-writing.7.W.3d",
        "ccss-writing.7.W.3e",
      ],
      subDomain: "narrative",
      universeRefs: ["u.writing.ccss.w-7-3"],
      evidenceStatements: [
        "Produces a complete real or imagined narrative with controlled point of view, technique, and well-structured event sequences",
        "Sustains viewpoint and tone from the hook through the reflective conclusion",
      ],
    },

    // Production, technology, research — W.7 codes.
    {
      id: "ccss-writing.7.W.4",
      title: "Deliver reader-ready work on any task",
      description:
        "I can reshape the same ideas for different assignments, changing how much I say, in what order, and in what voice.",
      subject: "writing",
      gradeBand: "7",
      frameworkRefs: [{ framework: "CCSS-ELA", code: "W.7.4" }],
      prerequisites: ["ccss-writing.6.W.4"],
      subDomain: "revision",
      universeRefs: ["u.writing.ccss.w-7-4"],
      evidenceStatements: [
        "Produces clear, coherent writing appropriate to task, purpose, and audience across different genres and assignments",
        "Names or shows the development, organization, and style decisions made for a specific audience",
      ],
    },
    {
      id: "ccss-writing.7.W.5",
      title: "Revise with purpose and audience as the test",
      description:
        "I can judge each revision by whether it serves my purpose and audience better, not just by length.",
      subject: "writing",
      gradeBand: "7",
      frameworkRefs: [{ framework: "CCSS-ELA", code: "W.7.5" }],
      prerequisites: ["ccss-writing.6.W.5"],
      subDomain: "revision",
      universeRefs: ["u.writing.ccss.w-7-5"],
      evidenceStatements: [
        "Improves a draft by planning, revising, editing, or rewriting, with some peer and adult support, focusing on how well purpose and audience have been addressed",
        "Evaluates a proposed change against the piece's purpose and accepts or rejects it accordingly",
      ],
    },
    {
      id: "ccss-writing.7.W.6",
      title: "Publish with links and cited sources",
      description:
        "I can publish writing online that links to its sources and cites them, working with others as I go.",
      subject: "writing",
      gradeBand: "7",
      frameworkRefs: [{ framework: "CCSS-ELA", code: "W.7.6" }],
      prerequisites: ["ccss-writing.6.W.6"],
      subDomain: "revision",
      universeRefs: ["u.writing.ccss.w-7-6"],
      evidenceStatements: [
        "Uses technology to produce and publish writing that links to and cites sources",
        "Interacts and collaborates with others through the publishing tool, including on sources and citations",
      ],
    },
    {
      id: "ccss-writing.7.W.7",
      title: "Let findings breed better questions",
      description:
        "I can research a question across sources and come away with sharper follow-up questions to pursue.",
      subject: "writing",
      gradeBand: "7",
      frameworkRefs: [{ framework: "CCSS-ELA", code: "W.7.7" }],
      prerequisites: ["ccss-writing.6.W.7"],
      subDomain: "research",
      universeRefs: ["u.writing.ccss.w-7-7"],
      evidenceStatements: [
        "Conducts a short research project answering a question with several sources",
        "Generates additional related, focused questions for further research and investigation from what was found",
      ],
    },
    {
      id: "ccss-writing.7.W.8",
      title: "Search smart, assess, and cite",
      description:
        "I can use effective search terms, judge each source's credibility and accuracy, and cite what I use.",
      subject: "writing",
      gradeBand: "7",
      frameworkRefs: [{ framework: "CCSS-ELA", code: "W.7.8" }],
      prerequisites: ["ccss-writing.6.W.8"],
      subDomain: "research",
      universeRefs: ["u.writing.ccss.w-7-8"],
      evidenceStatements: [
        "Gathers information using effective search terms and assesses the accuracy and credibility of each source",
        "Quotes or paraphrases without plagiarizing, following a standard citation format",
      ],
    },
    {
      id: "ccss-writing.7.W.9a",
      title: "Write literary analysis the grade-seven way",
      description:
        "I can write about fiction, drama, and poetry using the comparisons and lenses I learned this year.",
      subject: "writing",
      gradeBand: "7",
      frameworkRefs: [{ framework: "CCSS-ELA", code: "W.7.9a" }],
      prerequisites: ["ccss-writing.6.W.9a"],
      subDomain: "research",
      universeRefs: ["u.writing.ccss.w-7-9a"],
      evidenceStatements: [
        "Writes about literature applying grade-7 analysis, such as comparing a fictional portrayal with a historical account of the same period",
        "Supports the analysis with cited evidence from the literary text",
      ],
    },
    {
      id: "ccss-writing.7.W.9b",
      title: "Audit an author's reasoning in writing",
      description:
        "I can write about nonfiction by tracing its argument and judging whether the evidence holds up.",
      subject: "writing",
      gradeBand: "7",
      frameworkRefs: [{ framework: "CCSS-ELA", code: "W.7.9b" }],
      prerequisites: ["ccss-writing.6.W.9b"],
      subDomain: "research",
      universeRefs: ["u.writing.ccss.w-7-9b"],
      evidenceStatements: [
        "Writes about literary nonfiction applying grade-7 analysis, assessing whether the reasoning is sound and the evidence relevant and sufficient",
        "Cites the specific passages whose reasoning or evidence the written assessment judges",
      ],
    },
    {
      id: "ccss-writing.7.W.9",
      title: "Make texts testify for your thinking",
      description:
        "I can draw the right evidence out of fiction or nonfiction to carry my analysis and research.",
      subject: "writing",
      gradeBand: "7",
      frameworkRefs: [{ framework: "CCSS-ELA", code: "W.7.9" }],
      prerequisites: ["ccss-writing.7.W.9a", "ccss-writing.7.W.9b"],
      subDomain: "research",
      universeRefs: ["u.writing.ccss.w-7-9"],
      evidenceStatements: [
        "For a claim about a text, finds two candidate passages, quotes or paraphrases the fitting one, and ties it to the claim in their own sentence",
        "Selects the strongest available evidence for a claim and explains or shows why it beats the alternatives",
      ],
    },
    {
      id: "ccss-writing.7.W.10",
      title: "Balance deadlines across writing projects",
      description:
        "I can keep several pieces moving: long ones through research and revision, short ones to their due dates.",
      subject: "writing",
      gradeBand: "7",
      frameworkRefs: [{ framework: "CCSS-ELA", code: "W.7.10" }],
      prerequisites: ["ccss-writing.7.W.2", "ccss-writing.7.W.3", "ccss-writing.7.W.4"],
      subDomain: "revision",
      universeRefs: ["u.writing.ccss.w-7-10"],
      evidenceStatements: [
        "Writes routinely over extended time frames, allotting time for research, reflection, and revision",
        "Writes routinely in shorter time frames for a range of discipline-specific tasks, purposes, and audiences, at the learner's own pace",
      ],
    },

    // ---- Grade 8 ----
    // Sentence construction — L.8.1 lettered parts, then the umbrella.
    {
      id: "ccss-writing.8.L.1a",
      title: "Put verbs to work as other parts of speech",
      description:
        "I can explain how verb forms like running, broken, and to win act as nouns or describers in a sentence.",
      subject: "writing",
      gradeBand: "8",
      frameworkRefs: [{ framework: "CCSS-ELA", code: "L.8.1a" }],
      prerequisites: ["ccss-writing.7.L.1a"],
      subDomain: "sentence-construction",
      universeRefs: ["u.writing.ccss.l-8-1a"],
      evidenceStatements: [
        "Identifies gerunds, participles, and infinitives in sentences and names each verbal's general function",
        "Explains or shows the job a particular verbal does in that sentence, such as a gerund acting as the subject",
      ],
    },
    {
      id: "ccss-writing.8.L.1b",
      title: "Flip between active and passive voice",
      description:
        "I can write a sentence in active or passive voice and convert one into the other.",
      subject: "writing",
      gradeBand: "8",
      frameworkRefs: [{ framework: "CCSS-ELA", code: "L.8.1b" }],
      prerequisites: ["ccss-writing.5.L.1c"],
      subDomain: "sentence-construction",
      universeRefs: ["u.writing.ccss.l-8-1b"],
      evidenceStatements: [
        "Forms verbs in both active and passive voice for the same event",
        "Identifies whether a given sentence is active or passive and names the doer in each",
      ],
    },
    {
      id: "ccss-writing.8.L.1c",
      title: "Shift a verb through its moods",
      description:
        "I can form verbs that state, command, ask, suppose, and wish — each mood on purpose.",
      subject: "writing",
      gradeBand: "8",
      frameworkRefs: [{ framework: "CCSS-ELA", code: "L.8.1c" }],
      prerequisites: ["ccss-writing.5.L.1c"],
      subDomain: "sentence-construction",
      universeRefs: ["u.writing.ccss.l-8-1c"],
      evidenceStatements: [
        "Forms verbs in the indicative, imperative, interrogative, conditional, and subjunctive moods",
        "Matches each mood to its use, such as subjunctive for a wish ('if I were taller')",
      ],
    },
    {
      id: "ccss-writing.8.L.1d",
      title: "Settle jolts in voice and mood",
      description:
        "I can catch a sentence that lurches between active and passive, or between moods, and steady it.",
      subject: "writing",
      gradeBand: "8",
      frameworkRefs: [{ framework: "CCSS-ELA", code: "L.8.1d" }],
      prerequisites: ["ccss-writing.8.L.1b", "ccss-writing.8.L.1c"],
      subDomain: "sentence-construction",
      universeRefs: ["u.writing.ccss.l-8-1d"],
      evidenceStatements: [
        "Finds inappropriate shifts in verb voice and mood within a passage and corrects them",
        "Distinguishes a purposeful voice change from an accidental lurch, keeping the first and fixing the second",
      ],
    },
    {
      id: "ccss-writing.8.L.1",
      title: "Handle the full verb system in your prose",
      description:
        "I can use verbals, voices, and moods deliberately, with no accidental shifts, across a piece.",
      subject: "writing",
      gradeBand: "8",
      frameworkRefs: [{ framework: "CCSS-ELA", code: "L.8.1" }],
      prerequisites: ["ccss-writing.8.L.1a", "ccss-writing.8.L.1d"],
      subDomain: "sentence-construction",
      universeRefs: ["u.writing.ccss.l-8-1"],
      evidenceStatements: [
        "Writes a passage using a verbal, both voices, and more than one mood, all grammatically controlled",
        "Edits a flawed passage for verbal use and voice or mood consistency in one pass",
      ],
    },

    // Sentence construction — L.8.2 lettered parts, then the umbrella.
    {
      id: "ccss-writing.8.L.2a",
      title: "Choose the mark that makes the pause",
      description:
        "I can pick a comma, ellipsis, or dash to create exactly the pause or break I want.",
      subject: "writing",
      gradeBand: "8",
      frameworkRefs: [{ framework: "CCSS-ELA", code: "L.8.2a" }],
      prerequisites: ["ccss-writing.6.L.2a"],
      subDomain: "sentence-construction",
      universeRefs: ["u.writing.ccss.l-8-2a"],
      evidenceStatements: [
        "Uses a comma, an ellipsis, and a dash each to indicate a pause or break in their own sentences",
        "Chooses between the three marks for a described pause effect, such as a trailing hesitation versus a sharp interruption",
      ],
    },
    {
      id: "ccss-writing.8.L.2b",
      title: "Trim quotations with honest dots",
      description:
        "I can use an ellipsis to show where I left words out of a quotation without changing its meaning.",
      subject: "writing",
      gradeBand: "8",
      frameworkRefs: [{ framework: "CCSS-ELA", code: "L.8.2b" }],
      prerequisites: ["ccss-writing.4.L.2b"],
      subDomain: "sentence-construction",
      universeRefs: ["u.writing.ccss.l-8-2b"],
      evidenceStatements: [
        "Shortens a quotation with an ellipsis marking the omission, keeping the quoted meaning intact",
        "Spots an omission that distorts the source's meaning and restores or re-cuts it fairly",
      ],
    },
    {
      id: "ccss-writing.8.L.2c",
      title: "Leave no spelling for the editor",
      description:
        "I can hand in writing whose spelling needs no outside correction, monitoring it myself.",
      subject: "writing",
      gradeBand: "8",
      frameworkRefs: [{ framework: "CCSS-ELA", code: "L.8.2c" }],
      prerequisites: ["ccss-writing.7.L.2b"],
      subDomain: "sentence-construction",
      universeRefs: ["u.writing.ccss.l-8-2c"],
      evidenceStatements: [
        "Produces final work with conventional spelling throughout, across genres and vocabulary tiers",
        "Self-monitors independently, choosing when to verify a word and with what tool",
      ],
    },
    {
      id: "ccss-writing.8.L.2",
      title: "Punctuate for meaning, down to the dots",
      description:
        "I can use pause marks, omission dots, and clean spelling so my mechanics carry my meaning.",
      subject: "writing",
      gradeBand: "8",
      frameworkRefs: [{ framework: "CCSS-ELA", code: "L.8.2" }],
      prerequisites: ["ccss-writing.8.L.2a", "ccss-writing.8.L.2c"],
      subDomain: "sentence-construction",
      universeRefs: ["u.writing.ccss.l-8-2"],
      evidenceStatements: [
        "Applies grade-8 punctuation and spelling conventions, including ellipses and dashes, across a finished piece",
        "Explains or shows how a punctuation choice in the piece serves its meaning",
      ],
    },

    // Sentence construction — L.8.3 lettered part, then the umbrella.
    {
      id: "ccss-writing.8.L.3a",
      title: "Angle the verb for the effect you want",
      description:
        "I can choose passive voice to spotlight the receiver, or the subjunctive to signal doubt, on purpose.",
      subject: "writing",
      gradeBand: "8",
      frameworkRefs: [{ framework: "CCSS-ELA", code: "L.8.3a" }],
      prerequisites: ["ccss-writing.8.L.1b", "ccss-writing.8.L.1c"],
      subDomain: "sentence-construction",
      universeRefs: ["u.writing.ccss.l-8-3a"],
      evidenceStatements: [
        "Uses active and passive voice and the conditional and subjunctive moods to achieve named effects, such as emphasizing the actor or expressing uncertainty",
        "Explains or shows why a particular voice or mood choice fits the sentence's purpose",
      ],
    },
    {
      id: "ccss-writing.8.L.3",
      title: "Make grammar itself a stylistic instrument",
      description:
        "I can apply voice and mood choices across a piece so the grammar reinforces what it says.",
      subject: "writing",
      gradeBand: "8",
      frameworkRefs: [{ framework: "CCSS-ELA", code: "L.8.3" }],
      prerequisites: ["ccss-writing.8.L.3a"],
      subDomain: "sentence-construction",
      universeRefs: ["u.writing.ccss.l-8-3"],
      evidenceStatements: [
        "Revises a draft so voice and mood choices consistently serve its purpose and tone",
        "Carries a grammar-as-style observation from reading into a deliberate choice in their own writing",
      ],
    },

    // Argument writing — W.8.1 and its lettered parts.
    {
      id: "ccss-writing.8.W.1a",
      title: "Set your claim apart from the counterclaims",
      description:
        "I can introduce my claim, present the opposing claims fairly, and make clear how mine differs.",
      subject: "writing",
      gradeBand: "8",
      frameworkRefs: [{ framework: "CCSS-ELA", code: "W.8.1a" }],
      prerequisites: ["ccss-writing.6.W.1a"],
      subDomain: "opinion-argument",
      universeRefs: ["u.writing.ccss.w-8-1a"],
      evidenceStatements: [
        "Introduces claims, acknowledges opposing claims, and distinguishes the writer's claims from them explicitly",
        "Organizes reasons and evidence logically so the claim-counterclaim contrast stays visible",
      ],
    },
    {
      id: "ccss-writing.8.W.1b",
      title: "Argue from evidence that survives scrutiny",
      description:
        "I can support claims with reasoning and evidence an informed skeptic would accept as accurate.",
      subject: "writing",
      gradeBand: "8",
      frameworkRefs: [{ framework: "CCSS-ELA", code: "W.8.1b" }],
      prerequisites: ["ccss-writing.7.W.1b"],
      subDomain: "opinion-argument",
      universeRefs: ["u.writing.ccss.w-8-1b"],
      evidenceStatements: [
        "Supports claims with logical reasoning and relevant evidence from accurate, credible sources, demonstrating command of the topic or text",
        "Anticipates how a skeptical reader would test the evidence and shores up the weak point",
      ],
    },
    {
      id: "ccss-writing.8.W.1c",
      title: "Wire counterclaims into the argument's logic",
      description:
        "I can use connectors that show how my claims, the counterclaims, reasons, and evidence all relate.",
      subject: "writing",
      gradeBand: "8",
      frameworkRefs: [{ framework: "CCSS-ELA", code: "W.8.1c" }],
      prerequisites: ["ccss-writing.7.W.1c"],
      subDomain: "opinion-argument",
      universeRefs: ["u.writing.ccss.w-8-1c"],
      evidenceStatements: [
        "Uses words, phrases, and clauses to create cohesion and clarify relationships among claims, counterclaims, reasons, and evidence",
        "Signals the turn from counterclaim back to claim so the reader never loses the thread",
      ],
    },
    {
      id: "ccss-writing.8.W.1d",
      title: "Keep formality through the full apparatus",
      description:
        "I can hold a formal style while juggling counterclaims, citations, and rebuttals in one argument.",
      subject: "writing",
      gradeBand: "8",
      frameworkRefs: [{ framework: "CCSS-ELA", code: "W.8.1d" }],
      prerequisites: ["ccss-writing.7.W.1d"],
      subDomain: "opinion-argument",
      universeRefs: ["u.writing.ccss.w-8-1d"],
      evidenceStatements: [
        "Holds one consistent formal register through the claim, counterclaim, citation, and rebuttal sections of a single argument",
        "Keeps the register steady at the piece's most heated point of disagreement",
      ],
    },
    {
      id: "ccss-writing.8.W.1e",
      title: "Conclude a case that weighed both sides",
      description:
        "I can end with a conclusion that supports my argument precisely because it faced the counterclaims.",
      subject: "writing",
      gradeBand: "8",
      frameworkRefs: [{ framework: "CCSS-ELA", code: "W.8.1e" }],
      prerequisites: ["ccss-writing.7.W.1e"],
      subDomain: "opinion-argument",
      universeRefs: ["u.writing.ccss.w-8-1e"],
      evidenceStatements: [
        "Writes a concluding statement or section that follows from and supports the argument presented",
        "Draws the counterclaim's defeat or concession into the conclusion rather than ignoring it",
      ],
    },
    {
      id: "ccss-writing.8.W.1",
      title: "Mount a complete two-sided argument",
      description:
        "I can write an argument that states, opposes, supports, and concludes a claim as one reasoned whole.",
      subject: "writing",
      gradeBand: "8",
      frameworkRefs: [{ framework: "CCSS-ELA", code: "W.8.1" }],
      prerequisites: [
        "ccss-writing.8.W.1a",
        "ccss-writing.8.W.1b",
        "ccss-writing.8.W.1c",
        "ccss-writing.8.W.1d",
        "ccss-writing.8.W.1e",
      ],
      subDomain: "opinion-argument",
      universeRefs: ["u.writing.ccss.w-8-1"],
      evidenceStatements: [
        "Produces a complete written argument supporting claims with clear reasons and relevant evidence while engaging counterclaims",
        "Sustains logic, cohesion, and formality from the distinguished claim to the supporting conclusion",
      ],
    },

    // Informative writing — W.8.2 and its lettered parts.
    {
      id: "ccss-writing.8.W.2a",
      title: "Organize ideas into broader categories",
      description:
        "I can preview my topic and gather its ideas into wider categories that structure the whole piece.",
      subject: "writing",
      gradeBand: "8",
      frameworkRefs: [{ framework: "CCSS-ELA", code: "W.8.2a" }],
      prerequisites: ["ccss-writing.7.W.2a"],
      subDomain: "informative",
      universeRefs: ["u.writing.ccss.w-8-2a"],
      evidenceStatements: [
        "Introduces a topic clearly, previewing what follows, and organizes ideas into broader categories",
        "Uses formatting, graphics, or multimedia where they aid comprehension of the category structure",
      ],
    },
    {
      id: "ccss-writing.8.W.2b",
      title: "Develop with the well-chosen, not the available",
      description:
        "I can build out a topic with the facts, details, and quotations that serve it best, not just any that fit.",
      subject: "writing",
      gradeBand: "8",
      frameworkRefs: [{ framework: "CCSS-ELA", code: "W.8.2b" }],
      prerequisites: ["ccss-writing.7.W.2b"],
      subDomain: "informative",
      universeRefs: ["u.writing.ccss.w-8-2b"],
      evidenceStatements: [
        "Develops the topic with relevant, well-chosen facts, definitions, concrete details, quotations, and examples",
        "Ranks candidate support for a section and defends or shows the selection made",
      ],
    },
    {
      id: "ccss-writing.8.W.2c",
      title: "Vary the connective tissue",
      description:
        "I can vary my transitions so cohesion never turns mechanical while relationships stay clear.",
      subject: "writing",
      gradeBand: "8",
      frameworkRefs: [{ framework: "CCSS-ELA", code: "W.8.2c" }],
      prerequisites: ["ccss-writing.7.W.2c"],
      subDomain: "informative",
      universeRefs: ["u.writing.ccss.w-8-2c"],
      evidenceStatements: [
        "Links the sections of an explanation with at least three different transition forms, each matched to the relation it marks",
        "Replaces repetitive connective patterns with varied ones that preserve the logic",
      ],
    },
    {
      id: "ccss-writing.8.W.2d",
      title: "Keep precision across the category span",
      description:
        "I can hold precise, subject-specific wording steady across every category my piece covers.",
      subject: "writing",
      gradeBand: "8",
      frameworkRefs: [{ framework: "CCSS-ELA", code: "W.8.2d" }],
      prerequisites: ["ccss-writing.7.W.2d"],
      subDomain: "informative",
      universeRefs: ["u.writing.ccss.w-8-2d"],
      evidenceStatements: [
        "Uses precise language and domain-specific vocabulary consistently across the piece's broader categories",
        "Aligns terminology between sections so the same concept keeps the same precise name",
      ],
    },
    {
      id: "ccss-writing.8.W.2e",
      title: "Formalize every channel of the piece",
      description:
        "I can keep the formal register uniform across my text, headings, graphics, and multimedia captions.",
      subject: "writing",
      gradeBand: "8",
      frameworkRefs: [{ framework: "CCSS-ELA", code: "W.8.2e" }],
      prerequisites: ["ccss-writing.7.W.2e"],
      subDomain: "informative",
      universeRefs: ["u.writing.ccss.w-8-2e"],
      evidenceStatements: [
        "Matches the register of multimedia captions, graphic labels, and other non-text elements to the formal body text of one piece",
        "Audits a multimodal draft for register breaks and normalizes them",
      ],
    },
    {
      id: "ccss-writing.8.W.2f",
      title: "Synthesize the categories in your close",
      description:
        "I can end an explanation by drawing its separate categories together into one supported takeaway.",
      subject: "writing",
      gradeBand: "8",
      frameworkRefs: [{ framework: "CCSS-ELA", code: "W.8.2f" }],
      prerequisites: ["ccss-writing.7.W.2f"],
      subDomain: "informative",
      universeRefs: ["u.writing.ccss.w-8-2f"],
      evidenceStatements: [
        "Writes a concluding statement or section that follows from and supports the information presented, synthesizing across its categories",
        "Upgrades a single-section recap into a conclusion that spans the whole explanation",
      ],
    },
    {
      id: "ccss-writing.8.W.2",
      title: "Explain at the level of a whole system",
      description:
        "I can select, organize, and analyze content so categories, evidence, and style explain a topic as one system.",
      subject: "writing",
      gradeBand: "8",
      frameworkRefs: [{ framework: "CCSS-ELA", code: "W.8.2" }],
      prerequisites: [
        "ccss-writing.8.W.2a",
        "ccss-writing.8.W.2b",
        "ccss-writing.8.W.2c",
        "ccss-writing.8.W.2d",
        "ccss-writing.8.W.2e",
        "ccss-writing.8.W.2f",
      ],
      subDomain: "informative",
      universeRefs: ["u.writing.ccss.w-8-2"],
      evidenceStatements: [
        "Produces a complete informative piece examining a topic through selected, organized, and analyzed content in broader categories",
        "Sustains well-chosen support, varied cohesion, precision, and formality to a synthesizing conclusion",
      ],
    },

    // Narrative writing — W.8.3 and its lettered parts.
    {
      id: "ccss-writing.8.W.3a",
      title: "Open with context, viewpoint, and momentum",
      description:
        "I can engage the reader with an opening whose context and point of view launch a logical event flow.",
      subject: "writing",
      gradeBand: "8",
      frameworkRefs: [{ framework: "CCSS-ELA", code: "W.8.3a" }],
      prerequisites: ["ccss-writing.7.W.3a"],
      subDomain: "narrative",
      universeRefs: ["u.writing.ccss.w-8-3a"],
      evidenceStatements: [
        "Engages and orients the reader by establishing a context and point of view and introducing a narrator or characters",
        "Organizes an event sequence that unfolds naturally and logically from that opening",
      ],
    },
    {
      id: "ccss-writing.8.W.3b",
      title: "Add reflection to your narrative toolkit",
      description:
        "I can let my characters talk, act, and then pause to think, so each scene deepens the story.",
      subject: "writing",
      gradeBand: "8",
      frameworkRefs: [{ framework: "CCSS-ELA", code: "W.8.3b" }],
      prerequisites: ["ccss-writing.7.W.3b"],
      subDomain: "narrative",
      universeRefs: ["u.writing.ccss.w-8-3b"],
      evidenceStatements: [
        "Uses narrative techniques including dialogue, pacing, description, and reflection to develop experiences, events, and characters",
        "Writes a reflective beat in which a character processes what an event means",
      ],
    },
    {
      id: "ccss-writing.8.W.3c",
      title: "Show how the events bear on each other",
      description:
        "I can use transitions that reveal not just when events happen but how they connect and matter.",
      subject: "writing",
      gradeBand: "8",
      frameworkRefs: [{ framework: "CCSS-ELA", code: "W.8.3c" }],
      prerequisites: ["ccss-writing.7.W.3c"],
      subDomain: "narrative",
      universeRefs: ["u.writing.ccss.w-8-3c"],
      evidenceStatements: [
        "Uses a variety of transition words, phrases, and clauses to convey sequence, signal shifts in time frame or setting, and show the relationships among experiences and events",
        "Clarifies a cause-or-consequence link between two events through the transition that joins them",
      ],
    },
    {
      id: "ccss-writing.8.W.3d",
      title: "Hold sensory precision through every scene",
      description:
        "I can sustain precise wording, telling details, and sensory language from first scene to last.",
      subject: "writing",
      gradeBand: "8",
      frameworkRefs: [{ framework: "CCSS-ELA", code: "W.8.3d" }],
      prerequisites: ["ccss-writing.7.W.3d"],
      subDomain: "narrative",
      universeRefs: ["u.writing.ccss.w-8-3d"],
      evidenceStatements: [
        "Captures action and conveys experiences with precise words, relevant descriptive details, and sensory language across all scenes",
        "Brings a neglected scene up to the sensory standard of the story's strongest one",
      ],
    },
    {
      id: "ccss-writing.8.W.3e",
      title: "Reflect on the journey at the close",
      description:
        "I can end with a conclusion that follows the events and says what the experience came to mean.",
      subject: "writing",
      gradeBand: "8",
      frameworkRefs: [{ framework: "CCSS-ELA", code: "W.8.3e" }],
      prerequisites: ["ccss-writing.7.W.3e"],
      subDomain: "narrative",
      universeRefs: ["u.writing.ccss.w-8-3e"],
      evidenceStatements: [
        "Writes a conclusion that follows from and reflects on the narrated experiences or events",
        "Connects the closing reflection to the story's point of view established at the start",
      ],
    },
    {
      id: "ccss-writing.8.W.3",
      title: "Deliver a narrative with full command",
      description:
        "I can write a story that runs viewpoint, technique, connected events, and reflection as one craft.",
      subject: "writing",
      gradeBand: "8",
      frameworkRefs: [{ framework: "CCSS-ELA", code: "W.8.3" }],
      prerequisites: [
        "ccss-writing.8.W.3a",
        "ccss-writing.8.W.3b",
        "ccss-writing.8.W.3c",
        "ccss-writing.8.W.3d",
        "ccss-writing.8.W.3e",
      ],
      subDomain: "narrative",
      universeRefs: ["u.writing.ccss.w-8-3"],
      evidenceStatements: [
        "Produces a complete real or imagined narrative with effective technique, relevant details, well-structured sequences, and reflection",
        "Keeps viewpoint, event relationships, and reflective close coherent through the whole story",
      ],
    },

    // Production, technology, research — W.8 codes.
    {
      id: "ccss-writing.8.W.6",
      title: "Publish work that displays its connections",
      description:
        "I can use digital tools to present writing so the relationships between its ideas show, and build it with others.",
      subject: "writing",
      gradeBand: "8",
      frameworkRefs: [{ framework: "CCSS-ELA", code: "W.8.6" }],
      prerequisites: ["ccss-writing.7.W.6"],
      subDomain: "revision",
      universeRefs: ["u.writing.ccss.w-8-6"],
      evidenceStatements: [
        "Uses technology to produce and publish writing and to present the relationships between information and ideas efficiently, such as with links, structure, or visuals",
        "Collaborates with others through the tool while keeping the piece's idea-structure coherent",
      ],
    },
    {
      id: "ccss-writing.8.W.7",
      title: "Research a question you posed yourself",
      description:
        "I can pose my own research question, pursue it across sources, and surface the next questions it opens.",
      subject: "writing",
      gradeBand: "8",
      frameworkRefs: [{ framework: "CCSS-ELA", code: "W.8.7" }],
      prerequisites: ["ccss-writing.7.W.7"],
      subDomain: "research",
      universeRefs: ["u.writing.ccss.w-8-7"],
      evidenceStatements: [
        "Conducts a short research project answering a question, including a self-generated one, drawing on several sources",
        "Generates additional related, focused questions that allow for multiple avenues of exploration",
      ],
    },
    {
      id: "ccss-writing.8.W.8",
      title: "Run a clean, cited research pipeline",
      description:
        "I can search effectively, judge each source, and move its ideas into my work only with quotes or credit.",
      subject: "writing",
      gradeBand: "8",
      frameworkRefs: [{ framework: "CCSS-ELA", code: "W.8.8" }],
      prerequisites: ["ccss-writing.7.W.8"],
      subDomain: "research",
      universeRefs: ["u.writing.ccss.w-8-8"],
      evidenceStatements: [
        "Gathers information from multiple print and digital sources using effective search terms and assesses each source's credibility and accuracy",
        "Quotes or paraphrases while avoiding plagiarism and following a standard citation format throughout a project",
      ],
    },
    {
      id: "ccss-writing.8.W.9a",
      title: "Trace the old stories inside the new",
      description:
        "I can write about how a modern story draws on myths, older fiction, or traditional tales, with evidence.",
      subject: "writing",
      gradeBand: "8",
      frameworkRefs: [{ framework: "CCSS-ELA", code: "W.8.9a" }],
      prerequisites: ["ccss-writing.7.W.9a"],
      subDomain: "research",
      universeRefs: ["u.writing.ccss.w-8-9a"],
      evidenceStatements: [
        "Writes about literature applying grade-8 analysis, such as showing how a modern work draws on themes or characters from myths or traditional stories",
        "Supports each connection with cited details from both the modern and the source material",
      ],
    },
    {
      id: "ccss-writing.8.W.9b",
      title: "Call out the irrelevant evidence in writing",
      description:
        "I can write about nonfiction by judging its reasoning and flagging evidence that does not belong.",
      subject: "writing",
      gradeBand: "8",
      frameworkRefs: [{ framework: "CCSS-ELA", code: "W.8.9b" }],
      prerequisites: ["ccss-writing.7.W.9b"],
      subDomain: "research",
      universeRefs: ["u.writing.ccss.w-8-9b"],
      evidenceStatements: [
        "Writes about literary nonfiction applying grade-8 analysis, evaluating whether reasoning is sound and evidence relevant and sufficient",
        "Identifies where irrelevant evidence is introduced and shows why it does not support the claim",
      ],
    },
    {
      id: "ccss-writing.8.W.9",
      title: "Let the evidence argue for you",
      description:
        "I can anchor any analysis, reflection, or research claim in the exact textual evidence that proves it.",
      subject: "writing",
      gradeBand: "8",
      frameworkRefs: [{ framework: "CCSS-ELA", code: "W.8.9" }],
      prerequisites: ["ccss-writing.8.W.9a", "ccss-writing.8.W.9b"],
      subDomain: "research",
      universeRefs: ["u.writing.ccss.w-8-9"],
      evidenceStatements: [
        "Builds a written analysis in which every claim is paired with a quoted or paraphrased passage and a sentence saying what that passage proves",
        "Weighs competing pieces of evidence and justifies or shows which carries the claim",
      ],
    },
    {
      id: "ccss-writing.8.W.10",
      title: "Own your writing schedule end to end",
      description:
        "I can plan my own extended and single-sitting writing across subjects and see each piece through.",
      subject: "writing",
      gradeBand: "8",
      frameworkRefs: [{ framework: "CCSS-ELA", code: "W.8.10" }],
      prerequisites: ["ccss-writing.8.W.1", "ccss-writing.8.W.2", "ccss-writing.8.W.3"],
      subDomain: "revision",
      universeRefs: ["u.writing.ccss.w-8-10"],
      evidenceStatements: [
        "Plans and carries an extended piece through research, reflection, and revision over multiple weeks with self-set checkpoints",
        "Produces single-sitting pieces across discipline-specific tasks, purposes, and audiences, at the learner's own pace",
      ],
    },
  ],
};
