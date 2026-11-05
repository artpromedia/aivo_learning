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
  status: "draft",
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
      prerequisites: ["ccss-writing.K.L.1a", "ccss-writing.K.L.1c", "ccss-writing.K.L.1f"],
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
      // SME sheet). Both skills list the umbrella entry.
      id: "ccss-writing.1.L.1",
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
        "Places commas correctly in a date and in a list of three single words",
        "Finds the missing comma in a short list sentence",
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
        "Writes an untaught word so that every sound is shown by a sensible letter choice",
        "Reads back their invented spelling so a listener can recognize the intended word",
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
        "In a self-produced piece of a few sentences, applies capitals for names and sentence starts, end marks, and taught spellings",
        "Checks a draft against a simple rules list and fixes at least one capital, punctuation, or spelling slip",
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
      prerequisites: ["ccss-writing.2.L.1b", "ccss-writing.2.L.1d", "ccss-writing.2.L.1f"],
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
      prerequisites: ["ccss-writing.3.L.1f", "ccss-writing.3.L.1i"],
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
      prerequisites: ["ccss-writing.3.L.2a", "ccss-writing.3.L.2c", "ccss-writing.3.L.2e"],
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
        "I can connect my opinion to my reasons with words like because, since, and for example.",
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
        "I can study a topic and write a whole piece that shares its ideas and information clearly.",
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
  ],
};
