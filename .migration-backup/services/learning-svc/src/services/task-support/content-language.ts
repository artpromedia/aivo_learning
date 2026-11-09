/**
 * task-support@v1 sentence-construction and tense/time items
 * (LANG-SENT@v1, LANG-TENSE@v1), ENGINEERING-AUTHORED, status `in_review`.
 *
 * English items follow the sentence progression (model reconstruction →
 * flexible composition → combining → independent generation) and the tense
 * cycle (recognition → contrast with a frame → produce → narrative shift),
 * each claiming only the demand it elicits. Spanish items stay inside the
 * item bank's stated Spanish scope (present forms at 6-8, preterite at
 * 9-12 — `seed-world-languages-depth.ts`); no other target language is
 * offered, and nothing here applies English rules to Spanish.
 */
import type { TaskSupportItemDraft } from "@aivo/lesson-shell";

const VERSION = "task-support@v1" as const;
const en = { instruction: "en", target: "en", response: "en" } as const;
const es = { instruction: "en", target: "es", response: "es" } as const;

function lang(input: {
  key: string;
  schema: "LANG-SENT@v1" | "LANG-TENSE@v1";
  construct: string;
  payload: Record<string, unknown>;
  answerKey: Record<string, unknown>;
  scoringMode?: "auto" | "adult_review";
  /** Canonical subjects served and the objective codes taught (binding requires a match). */
  subjects: string[];
  alignment: string[];
}): TaskSupportItemDraft {
  const family = input.schema === "LANG-SENT@v1" ? "sentence" : "tense";
  return {
    itemKey: input.key,
    version: 1,
    schema: input.schema,
    construct: input.construct,
    scoringMode: input.scoringMode ?? "auto",
    status: "in_review",
    reviewedBy: null,
    payload: { contractVersion: VERSION, subjects: input.subjects, family, readAloud: "permitted", ageNeutral: true, languageDemands: ["sentence_structure"], supports: [], ...input.payload },
    answerKey: { contractVersion: VERSION, family, supports: [], feedback: {}, alignment: input.alignment, ...input.answerKey },
  };
}

const readAloudPrompt = (content: string) => ({
  descriptor: { id: "sp-read", category: "read_aloud", label: "Read it to me" },
  server: { id: "sp-read", category: "read_aloud", assistanceKind: "accommodation", affects: "all", content },
});

export const LANGUAGE_ITEMS: TaskSupportItemDraft[] = [
  // ---- Sentence construction (English) ---------------------------------
  lang({
    key: "sage.sent.reconstruct-model.k2-001",
    subjects: ["writing"],
    alignment: ["L.K.1.F", "W.K.1"],
    schema: "LANG-SENT@v1",
    construct: "writing.sentence.reconstruct_model",
    payload: {
      demand: "reconstruction",
      gradeBand: "K-2",
      language: en,
      progression: "parts",
      prompt: "Build the sentence from the model.",
      stimulus: { kind: "idea", text: "Tell what you like." },
      model: { text: "I like the park.", shownAs: "instructional_model" },
      tokens: [
        { id: "w1", text: "I" },
        { id: "w2", text: "like" },
        { id: "w3", text: "the" },
        { id: "w4", text: "park" },
      ],
      responseMethods: ["tokens", "aac", "text"],
      supports: [readAloudPrompt("I like the park.").descriptor],
    },
    answerKey: {
      rubric: {
        version: "sent-reconstruct@1",
        language: "en",
        measures: [
          { dimension: "completeness", role: "target" },
          { dimension: "meaning", role: "target" },
        ],
        accepted: ["i like the park"],
        reconstruction: { sequences: [["I", "like", "the", "park"]] },
      },
      supports: [readAloudPrompt("I like the park.").server],
      workedSolution: "I like the park.",
      examples: [
        { label: "model rebuilt in order", response: { method: "tokens", tokens: ["w1", "w2", "w3", "w4"] }, expect: { completeness: "demonstrated", meaning: "demonstrated" } },
        { label: "words out of order", response: { method: "tokens", tokens: ["w4", "w3", "w2", "w1"] }, expect: { completeness: "not_demonstrated" } },
      ],
    },
  }),

  lang({
    key: "sage.sent.compose-picture.k2-002",
    subjects: ["writing", "reading"],
    alignment: ["L.1.1.J", "L.K.1.F"],
    schema: "LANG-SENT@v1",
    construct: "writing.sentence.compose_with_word_bank",
    payload: {
      demand: "cued_formulation",
      gradeBand: "K-2",
      language: en,
      progression: "expand",
      prompt: "Look at the picture. Build a sentence that tells what happened. Add a describing word if you like.",
      stimulus: { kind: "picture", imageRef: "img-dog-cat-yard", alt: "A brown dog runs after a small cat across a yard." },
      tokens: [
        { id: "t1", text: "The" },
        { id: "t2", text: "the" },
        { id: "t3", text: "cat" },
        { id: "t4", text: "big" },
        { id: "t5", text: "dog" },
        { id: "t6", text: "chased" },
        { id: "t7", text: "little" },
        { id: "t8", text: "was" },
        { id: "t9", text: "by" },
        { id: "t10", text: "a" },
        { id: "t11", text: "sat" },
      ],
      guides: ["who", "action", "detail"],
      responseMethods: ["tokens", "aac", "text"],
    },
    answerKey: {
      rubric: {
        version: "sent-compose-picture@1",
        language: "en",
        measures: [
          { dimension: "meaning", role: "target" },
          { dimension: "completeness", role: "target" },
        ],
        accepted: [
          "(the|a) (big|little)? dog chased (the|a) (big|little)? cat",
          "(the|a) (big|little)? cat was chased by (the|a) (big|little)? dog",
        ],
        errors: [
          { pattern: "(the|a) (big|little)? cat chased (the|a) (big|little)? dog", dimension: "meaning", code: "meaning.roles_reversed", preserves: ["completeness"] },
          { pattern: "(the|a) (big|little)? dog (the|a) (big|little)? cat", dimension: "completeness", code: "completeness.missing_action", preserves: [] },
        ],
      },
      feedback: {
        "meaning.roles_reversed": "Look at the picture again: who is running after whom?",
        "completeness.missing_action": "What did the dog do? Add the action word.",
      },
      workedSolution: "The big dog chased the little cat.",
      examples: [
        { label: "active with detail, repeated 'the'", response: { method: "tokens", tokens: ["t1", "t4", "t5", "t6", "t2", "t3"] }, expect: { meaning: "demonstrated", completeness: "demonstrated" } },
        { label: "valid alternative order (passive)", response: { method: "tokens", tokens: ["t1", "t3", "t8", "t6", "t9", "t2", "t5"] }, expect: { meaning: "demonstrated", completeness: "demonstrated" } },
        { label: "roles reversed", response: { method: "tokens", tokens: ["t1", "t3", "t6", "t2", "t5"] }, expect: { meaning: "not_demonstrated", completeness: "demonstrated" } },
      ],
    },
  }),

  lang({
    key: "sage.sent.generate-picture.k2-003",
    subjects: ["writing"],
    alignment: ["L.1.1.J", "W.1.3"],
    schema: "LANG-SENT@v1",
    construct: "writing.sentence.independent_generation",
    scoringMode: "adult_review",
    payload: {
      demand: "independent_generation",
      gradeBand: "K-2",
      language: en,
      progression: "generate",
      prompt: "Look at the picture. Tell about it in one sentence.",
      stimulus: { kind: "picture", imageRef: "img-girl-ball", alt: "A girl in a park, her foot touching a red ball." },
      tokens: [
        { id: "g1", text: "girl" },
        { id: "g2", text: "boy" },
        { id: "g3", text: "the" },
        { id: "g4", text: "a" },
        { id: "g5", text: "kicks" },
        { id: "g6", text: "kicked" },
        { id: "g7", text: "throws" },
        { id: "g8", text: "ball" },
        { id: "g9", text: "red" },
        { id: "g10", text: "big" },
        { id: "g11", text: "she" },
        { id: "g12", text: "is" },
        { id: "g13", text: "kicking" },
        { id: "g14", text: "dog" },
        { id: "g15", text: "The" },
      ],
      responseMethods: ["text", "aac", "tokens", "dictation", "handwriting"],
    },
    answerKey: {
      rubric: {
        version: "sent-generate-picture@1",
        language: "en",
        measures: [
          { dimension: "meaning", role: "target" },
          { dimension: "completeness", role: "target" },
          { dimension: "punctuation", role: "companion" },
        ],
        accepted: [
          "(the|a) (little)? girl (kicks|kicked|is_kicking) (the|a|her) (red|big)? ball {any:0-3}",
          "she (kicks|kicked|is_kicking) (the|a|her) (red|big)? ball {any:0-3}",
        ],
        errors: [
          { pattern: "(the|a) (little)? girl (the|a|her)? (red|big)? ball", dimension: "completeness", code: "completeness.missing_action", preserves: ["meaning"] },
          { pattern: "(the|a)? ball (kicks|kicked) (the|a)? girl", dimension: "meaning", code: "meaning.roles_reversed", preserves: ["completeness"] },
        ],
        punctuation: { capital: true, terminal: true },
      },
      feedback: {
        "completeness.missing_action": "What is the girl doing? Add an action word.",
        "meaning.roles_reversed": "Who is doing the kicking?",
      },
      workedSolution: "The girl kicks the red ball.",
      examples: [
        { label: "typed, valid", response: { method: "text", text: "The girl kicked the red ball." }, expect: { meaning: "demonstrated", completeness: "demonstrated", punctuation: "demonstrated" } },
        { label: "AAC, valid alternative", response: { method: "aac", tokens: ["g11", "g12", "g13", "g3", "g8"] }, expect: { meaning: "demonstrated", completeness: "demonstrated", punctuation: "not_assessed" } },
        { label: "outside the rubric goes to review", response: { method: "text", text: "We play outside after lunch." }, expect: { meaning: "uncertain", completeness: "uncertain" } },
        { label: "missing the action", response: { method: "text", text: "The girl the red ball." }, expect: { completeness: "not_demonstrated", meaning: "demonstrated" } },
      ],
    },
  }),

  lang({
    key: "sage.sent.combine-because.6-8-004",
    subjects: ["writing", "speech"],
    alignment: ["L.3.1.I", "L.7.1.B", "asha.school.syn.complex"],
    schema: "LANG-SENT@v1",
    construct: "language.sentence.combine_with_connective",
    payload: {
      demand: "cued_formulation",
      gradeBand: "6-8",
      language: en,
      progression: "combine",
      prompt: "Join the two sentences into one sentence with a joining word that shows why.",
      stimulus: { kind: "clauses" },
      clauses: [
        { id: "c1", text: "We postponed the recording." },
        { id: "c2", text: "The fire alarm went off." },
      ],
      connectives: [
        { id: "k1", text: "because" },
        { id: "k2", text: "although" },
        { id: "k3", text: "while" },
      ],
      responseMethods: ["text", "tokens", "dictation", "aac", "choice"],
    },
    answerKey: {
      rubric: {
        version: "sent-combine-because@1",
        language: "en",
        measures: [
          { dimension: "completeness", role: "target" },
          { dimension: "meaning", role: "target" },
          { dimension: "connective", role: "target" },
        ],
        accepted: [
          "we postponed the recording because the fire alarm went off",
          "because the fire alarm went off we postponed the recording",
          "we postponed the recording since the fire alarm went off",
        ],
        errors: [
          { pattern: "we postponed the recording (although|while) the fire alarm went off", dimension: "connective", code: "connective.relationship", preserves: ["completeness"] },
          { pattern: "the fire alarm went off because we postponed the recording", dimension: "meaning", code: "meaning.cause_reversed", preserves: ["completeness", "connective"] },
        ],
        connective: { acceptedIds: ["k1"] },
      },
      feedback: { "meaning.cause_reversed": "Which happened first and caused the other?" },
      workedSolution: "We postponed the recording because the fire alarm went off.",
      examples: [
        { label: "combined, cause after", response: { method: "text", text: "We postponed the recording because the fire alarm went off." }, expect: { completeness: "demonstrated", meaning: "demonstrated", connective: "demonstrated" } },
        { label: "valid alternative clause order", response: { method: "text", text: "Because the fire alarm went off, we postponed the recording." }, expect: { completeness: "demonstrated", meaning: "demonstrated", connective: "demonstrated" } },
        { label: "wrong relationship", response: { method: "text", text: "We postponed the recording although the fire alarm went off." }, expect: { connective: "not_demonstrated", completeness: "demonstrated" } },
        { label: "connector only is not full-sentence evidence", response: { method: "choice", connectiveId: "k1" }, expect: { connective: "demonstrated", completeness: "not_assessed", meaning: "not_assessed" } },
      ],
    },
  }),

  lang({
    key: "sage.sent.connector-select.6-8-005",
    subjects: ["writing", "speech"],
    alignment: ["L.3.1.H", "asha.school.syn.complex"],
    schema: "LANG-SENT@v1",
    construct: "language.sentence.select_connective",
    payload: {
      demand: "recognition",
      gradeBand: "6-8",
      language: en,
      progression: "combine",
      prompt: "Which joining word shows why the recording was postponed?",
      stimulus: { kind: "clauses", text: "We postponed the recording. The fire alarm went off." },
      choices: [
        { id: "k1", text: "because" },
        { id: "k2", text: "although" },
        { id: "k3", text: "while" },
      ],
      responseMethods: ["choice", "aac"],
    },
    answerKey: {
      rubric: {
        version: "sent-connector-select@1",
        language: "en",
        measures: [{ dimension: "connective", role: "target" }],
        choice: { acceptedIds: ["k1"] },
      },
      workedSolution: "because",
      examples: [
        { label: "selects because", response: { method: "choice", choiceId: "k1" }, expect: { connective: "demonstrated" } },
        { label: "selects although", response: { method: "choice", choiceId: "k2" }, expect: { connective: "not_demonstrated" } },
      ],
    },
  }),

  // ---- Tense / time (English) ------------------------------------------
  lang({
    key: "sage.tense.past-select.k2-001",
    subjects: ["writing", "speech"],
    alignment: ["L.1.1.E", "L.2.1.D", "asha.speech.3.grammar.1"],
    schema: "LANG-TENSE@v1",
    construct: "language.tense.past_irregular.recognition",
    payload: {
      demand: "recognition",
      gradeBand: "K-2",
      language: en,
      phase: "guided",
      target: { feature: "past_simple_irregular_go", label: "Past: went", reference: "past", aspect: "simple" },
      time: { cue: "Yesterday", timeline: [{ id: "y", label: "Yesterday", when: "past" }, { id: "n", label: "Now", when: "present" }] },
      prompt: "Which word fits? Yesterday I ___ to the park.",
      stimulus: { kind: "scenario", text: "Yesterday I ___ to the park." },
      choices: [
        { id: "a", text: "went" },
        { id: "b", text: "go" },
        { id: "c", text: "going" },
      ],
      responseMethods: ["choice", "aac"],
    },
    answerKey: {
      rubric: {
        version: "tense-past-select@1",
        language: "en",
        measures: [
          { dimension: "verb_form", role: "target" },
          { dimension: "time_meaning", role: "target" },
        ],
        choice: { acceptedIds: ["a"] },
      },
      workedSolution: "Yesterday I went to the park.",
      examples: [
        { label: "selects went", response: { method: "choice", choiceId: "a" }, expect: { verb_form: "demonstrated", time_meaning: "demonstrated" } },
        { label: "selects go", response: { method: "choice", choiceId: "b" }, expect: { verb_form: "not_demonstrated" } },
      ],
    },
  }),

  lang({
    key: "sage.tense.past-produce.k2-002",
    subjects: ["writing", "speech"],
    alignment: ["L.2.1.D", "L.1.1.E"],
    schema: "LANG-TENSE@v1",
    construct: "language.tense.past_irregular.generation",
    payload: {
      demand: "independent_generation",
      gradeBand: "K-2",
      language: en,
      languageDemands: ["temporal", "sentence_structure"],
      phase: "produce",
      target: { feature: "past_simple_irregular_go", label: "Telling about yesterday", reference: "past", aspect: "simple" },
      time: { cue: "Yesterday", timeline: [{ id: "y", label: "Yesterday", when: "past" }, { id: "n", label: "Now", when: "present" }] },
      prompt: "Think about a trip to the park yesterday. Write or say one sentence about where you went.",
      stimulus: { kind: "event", text: "A trip to the park, yesterday." },
      responseMethods: ["text", "dictation", "aac", "handwriting", "tokens"],
      tokens: [
        { id: "p1", text: "I" },
        { id: "p2", text: "we" },
        { id: "p3", text: "go" },
        { id: "p4", text: "went" },
        { id: "p5", text: "goed" },
        { id: "p6", text: "to" },
        { id: "p7", text: "the" },
        { id: "p8", text: "park" },
        { id: "p9", text: "yesterday" },
        { id: "p10", text: "walked" },
        { id: "p11", text: "will" },
        { id: "p12", text: "store" },
      ],
      supports: [
        { id: "sp-hint", category: "verb_hint", label: "Help with the action word" },
        { id: "sp-model", category: "show_a_model", label: "Show me a sentence like it" },
      ],
    },
    answerKey: {
      rubric: {
        version: "tense-past-produce@1",
        language: "en",
        measures: [
          { dimension: "verb_form", role: "target" },
          { dimension: "time_meaning", role: "target" },
          { dimension: "completeness", role: "companion" },
        ],
        accepted: [
          "yesterday? (i|we|my_family|my_class) (went|walked|ran|rode|drove|biked) to the park (yesterday)? {any:0-4}",
          "yesterday? (i|we|my_family|my_class) (went|walked|ran|rode|drove|biked) (with_my|with_our) {any:1-2} to the park (yesterday)?",
        ],
        errors: [
          { pattern: "yesterday? (i|we|my_family|my_class) (goed|wented) to the park (yesterday)? {any:0-4}", dimension: "verb_form", code: "verb.irregular_past_go", preserves: ["completeness", "time_meaning"] },
          { pattern: "yesterday? (i|we|my_family|my_class) (go|goes) to the park (yesterday)? {any:0-4}", dimension: "verb_form", code: "verb.present_for_past", preserves: ["completeness"] },
          { pattern: "(i|we|my_family|my_class) will go to the park (yesterday)? {any:0-4}", dimension: "time_meaning", code: "time.future_for_past", preserves: ["completeness"] },
        ],
      },
      supports: [
        { id: "sp-hint", category: "verb_hint", assistanceKind: "linguistic_cue", affects: ["verb_form"], content: "The action already happened. The past of “go” is a special word: it does not end in -ed." },
        { id: "sp-model", category: "show_a_model", assistanceKind: "complete_model", affects: "all", content: "Here is a sentence like it: “Yesterday I went to the park.”" },
      ],
      feedback: {
        "verb.irregular_past_go": "You told about yesterday — great! “Go” has a special past word: “went”. Try “I went…”.",
        "verb.present_for_past": "This happened yesterday. Which word tells that it already happened?",
        "time.future_for_past": "“Will go” is for later. This trip was yesterday.",
      },
      workedSolution: "Yesterday I went to the park.",
      examples: [
        { label: "typed, valid", response: { method: "text", text: "Yesterday I went to the park." }, expect: { verb_form: "demonstrated", time_meaning: "demonstrated" } },
        { label: "valid alternative verb and detail", response: { method: "text", text: "We walked to the park with my dad yesterday." }, expect: { verb_form: "demonstrated", time_meaning: "demonstrated" } },
        { label: "valid alternative, detail at the end", response: { method: "text", text: "We walked to the park after school." }, expect: { verb_form: "demonstrated", time_meaning: "demonstrated" } },
        { label: "overregularised past", response: { method: "text", text: "I goed to the park." }, expect: { verb_form: "not_demonstrated", time_meaning: "demonstrated" } },
        { label: "unrelated sentence containing 'went'", response: { method: "text", text: "The moon went blue tomorrow." }, expect: { verb_form: "uncertain", time_meaning: "uncertain" } },
      ],
    },
  }),

  lang({
    key: "sage.tense.now-vs-yesterday.3-5-003",
    subjects: ["writing"],
    alignment: ["L.3.1.E", "L.4.1.B"],
    schema: "LANG-TENSE@v1",
    construct: "language.tense.progressive_vs_past.contrast",
    payload: {
      demand: "cued_formulation",
      gradeBand: "3-5",
      language: en,
      languageDemands: ["temporal"],
      phase: "contrast",
      target: { feature: "present_progressive_vs_past_simple", label: "Right now vs. yesterday", reference: "past", aspect: "progressive" },
      time: { timeline: [{ id: "n", label: "Right now", when: "present" }, { id: "y", label: "Yesterday", when: "past" }] },
      prompt: "Finish both sentences with an action word that fits the time.",
      stimulus: { kind: "scenario", text: "Sam goes to school a different way some days." },
      frame: {
        parts: [
          { kind: "text", text: "Right now, Sam" },
          { kind: "slot", id: "now", guide: "verb" },
          { kind: "text", text: "to school. Yesterday, Sam" },
          { kind: "slot", id: "past", guide: "verb" },
          { kind: "text", text: "to school." },
        ],
      },
      responseMethods: ["text", "dictation", "aac"],
    },
    answerKey: {
      rubric: {
        version: "tense-now-vs-yesterday@1",
        language: "en",
        measures: [
          { dimension: "verb_form", role: "target" },
          { dimension: "time_meaning", role: "target" },
        ],
        accepted: [
          "right now sam (is_walking|is_running|is_biking|is_riding_his_bike|is_skipping) to school yesterday sam (walked|ran|biked|rode_his_bike|skipped|went) to school",
        ],
        errors: [
          { pattern: "right now sam (walks|walked|walk) to school yesterday sam {any:1-4} to school", dimension: "verb_form", code: "aspect.progressive_for_now", preserves: [] },
          { pattern: "right now sam {any:1-4} to school yesterday sam (walk|walks|is_walking|run|runs|is_running) to school", dimension: "time_meaning", code: "time.past_needed", preserves: [] },
        ],
      },
      feedback: {
        "aspect.progressive_for_now": "For right now, use “is” and an -ing word: “is walking”.",
        "time.past_needed": "Yesterday already happened. Which form tells that?",
      },
      workedSolution: "Right now, Sam is walking to school. Yesterday, Sam walked to school.",
      examples: [
        { label: "contrast filled", response: { method: "text", slots: { now: "is walking", past: "rode his bike" } }, expect: { verb_form: "demonstrated", time_meaning: "demonstrated" } },
        { label: "present for yesterday", response: { method: "text", slots: { now: "is running", past: "runs" } }, expect: { time_meaning: "not_demonstrated" } },
      ],
    },
  }),

  lang({
    key: "sage.tense.reported-truth.6-8-004",
    subjects: ["writing"],
    alignment: ["L.5.1.D", "L.6.1"],
    schema: "LANG-TENSE@v1",
    construct: "language.tense.narrative_shift_and_general_truth",
    payload: {
      demand: "cued_formulation",
      gradeBand: "6-8",
      language: en,
      languageDemands: ["temporal", "reference"],
      phase: "produce",
      target: { feature: "reported_speech_general_truth", label: "Telling what someone said", reference: "past", aspect: "simple" },
      time: { cue: "Yesterday" },
      prompt: "Your teacher shared a science fact in class. Write one sentence telling what she said. You may use her exact words.",
      stimulus: { kind: "scenario", text: "In science class, the teacher shared a fact about the sun: it is a star." },
      responseMethods: ["text", "dictation"],
    },
    answerKey: {
      rubric: {
        version: "tense-reported-truth@1",
        language: "en",
        measures: [
          { dimension: "consistency", role: "target" },
          { dimension: "verb_form", role: "target" },
        ],
        accepted: [
          "yesterday? (my|our|the) teacher said (that)? the sun is a star (yesterday)?",
          "yesterday? (my|our|the) teacher said (that)? the sun was a star (yesterday)?",
          "yesterday? (my|our|the) teacher told (us|me|the_class) (that)? the sun (is|was) a star (yesterday)?",
        ],
        errors: [
          { pattern: "yesterday? (my|our|the) teacher (say|says|tell|tells) {any:0-2} the sun is a star (yesterday)?", dimension: "verb_form", code: "verb.reporting_verb_past", preserves: [] },
        ],
      },
      feedback: { "verb.reporting_verb_past": "She said it in class already, so the telling word is past: “said”. The fact itself can stay “is”." },
      workedSolution: "Yesterday my teacher said, “The sun is a star.”",
      examples: [
        { label: "quoted present inside a past narrative", response: { method: "text", text: "Yesterday my teacher said, \"The sun is a star.\"" }, expect: { consistency: "demonstrated", verb_form: "demonstrated" } },
        { label: "general truth kept present after said that", response: { method: "text", text: "Our teacher told us that the sun is a star." }, expect: { consistency: "demonstrated" } },
        { label: "backshift also valid", response: { method: "text", text: "The teacher said that the sun was a star." }, expect: { consistency: "demonstrated" } },
        { label: "present reporting verb", response: { method: "text", text: "Yesterday my teacher says the sun is a star." }, expect: { verb_form: "not_demonstrated" } },
      ],
    },
  }),

  // ---- Spanish (Lingua; within the item bank's Spanish scope) ----------
  lang({
    key: "lingua.tense.present-ar-select.es-6-8-001",
    subjects: ["world-languages"],
    alignment: ["world_languages.8.grammar", "WL.SP.PRESENT"],
    schema: "LANG-TENSE@v1",
    construct: "world_languages.es.present_ar.yo.recognition",
    payload: {
      demand: "recognition",
      gradeBand: "6-8",
      language: es,
      phase: "guided",
      target: { feature: "es_presente_ar_yo", label: "Presente: yo hablo", reference: "present", aspect: "simple" },
      time: { cue: "Todos los días" },
      prompt: "¿Qué palabra completa la oración? Todos los días yo ___ español.",
      stimulus: { kind: "scenario", text: "Todos los días yo ___ español." },
      choices: [
        { id: "a", text: "hablo" },
        { id: "b", text: "habla" },
        { id: "c", text: "hablar" },
      ],
      responseMethods: ["choice", "aac"],
    },
    answerKey: {
      rubric: {
        version: "es-present-ar-select@1",
        language: "es",
        measures: [{ dimension: "verb_form", role: "target" }],
        choice: { acceptedIds: ["a"] },
      },
      workedSolution: "Todos los días yo hablo español.",
      examples: [
        { label: "hablo", response: { method: "choice", choiceId: "a" }, expect: { verb_form: "demonstrated" } },
        { label: "habla", response: { method: "choice", choiceId: "b" }, expect: { verb_form: "not_demonstrated" } },
      ],
    },
  }),

  lang({
    key: "lingua.tense.preterite-ar-frame.es-9-12-002",
    subjects: ["world-languages"],
    alignment: ["world_languages.9.grammar", "WL.SP.PRETERITE"],
    schema: "LANG-TENSE@v1",
    construct: "world_languages.es.preterite_ar.yo.cued_formulation",
    payload: {
      demand: "cued_formulation",
      gradeBand: "9-12",
      language: es,
      languageDemands: ["temporal"],
      phase: "guided",
      target: { feature: "es_preterito_ar_yo", label: "Pretérito: yo hablé", reference: "past", aspect: "perfective" },
      time: { cue: "Ayer", timeline: [{ id: "ayer", label: "Ayer", when: "past" }, { id: "hoy", label: "Hoy", when: "present" }] },
      prompt: "Completa la oración con un verbo en pasado.",
      stimulus: { kind: "scenario", text: "Ayer pasaste la tarde con tu abuela." },
      frame: {
        parts: [
          { kind: "text", text: "Ayer yo" },
          { kind: "slot", id: "verbo", guide: "verb" },
          { kind: "text", text: "con mi abuela." },
        ],
      },
      responseMethods: ["text", "aac"],
    },
    answerKey: {
      rubric: {
        version: "es-preterite-ar-frame@1",
        language: "es",
        measures: [
          { dimension: "verb_form", role: "target" },
          { dimension: "time_meaning", role: "target" },
        ],
        accepted: ["ayer yo (hablé|caminé|cociné|cené|bailé|jugué) con mi abuela"],
        errors: [
          { pattern: "ayer yo (hablo|camino|cocino|ceno|bailo|juego) con mi abuela", dimension: "time_meaning", code: "verbo.presente_por_preterito", preserves: [] },
          { pattern: "ayer yo (hable|camine|cocine|cene|baile|jugue) con mi abuela", dimension: "verb_form", code: "verbo.acento_preterito", preserves: ["time_meaning"] },
        ],
      },
      feedback: {
        "verbo.presente_por_preterito": "Fue ayer. ¿Qué forma dice que ya pasó?",
        "verbo.acento_preterito": "Casi. En pasado, “yo hablé” lleva acento: hablé.",
      },
      workedSolution: "Ayer yo hablé con mi abuela.",
      examples: [
        { label: "preterite", response: { method: "text", slots: { verbo: "hablé" } }, expect: { verb_form: "demonstrated", time_meaning: "demonstrated" } },
        { label: "accent missing changes the form", response: { method: "text", slots: { verbo: "hable" } }, expect: { verb_form: "not_demonstrated", time_meaning: "demonstrated" } },
        { label: "present for past", response: { method: "text", slots: { verbo: "hablo" } }, expect: { time_meaning: "not_demonstrated" } },
      ],
    },
  }),

  lang({
    key: "lingua.sent.build-order.es-6-8-003",
    subjects: ["world-languages"],
    alignment: ["world_languages.6.interpersonal", "WL.SP.2"],
    schema: "LANG-SENT@v1",
    construct: "world_languages.es.sentence.word_order",
    payload: {
      demand: "cued_formulation",
      gradeBand: "6-8",
      language: es,
      progression: "clause",
      prompt: "Build the Spanish sentence for: “The cat drinks milk.”",
      stimulus: { kind: "idea", text: "The cat drinks milk." },
      tokens: [
        { id: "e1", text: "leche" },
        { id: "e2", text: "bebe" },
        { id: "e3", text: "pan" },
        { id: "e4", text: "gato" },
        { id: "e5", text: "come" },
        { id: "e6", text: "El" },
      ],
      responseMethods: ["tokens", "aac", "text"],
    },
    answerKey: {
      rubric: {
        version: "es-build-order@1",
        language: "es",
        measures: [
          { dimension: "meaning", role: "target" },
          { dimension: "completeness", role: "target" },
        ],
        accepted: ["el gato bebe leche"],
        errors: [
          { pattern: "el gato come (leche|pan)", dimension: "meaning", code: "significado.verbo", preserves: ["completeness"] },
          { pattern: "el gato leche bebe", dimension: "completeness", code: "orden.verbo_objeto", preserves: ["meaning"] },
        ],
      },
      feedback: { "orden.verbo_objeto": "En español, el verbo va antes de “leche”: El gato bebe leche." },
      workedSolution: "El gato bebe leche.",
      examples: [
        { label: "built in order", response: { method: "tokens", tokens: ["e6", "e4", "e2", "e1"] }, expect: { meaning: "demonstrated", completeness: "demonstrated" } },
        { label: "object before verb", response: { method: "tokens", tokens: ["e6", "e4", "e1", "e2"] }, expect: { completeness: "not_demonstrated", meaning: "demonstrated" } },
      ],
    },
  }),
];
