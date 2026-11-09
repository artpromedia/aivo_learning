/**
 * Lingua (world languages) — TutorPedagogyPack.
 *
 * The domain-pedagogy identity of the world-languages tutor: the full
 * instructional loop, a comprehensible-input-first representation ladder
 * (meaning grounded in objects and pictures → listening → embodied
 * response → structured exchange → script → open communication →
 * cross-language analysis), a misconception taxonomy spanning the four
 * communication modes the domain requirements enumerate (interpretive
 * listening/reading, interpersonal communication, presentational
 * speaking/writing) plus vocabulary, form/grammar in context, pragmatics,
 * pronunciation/comprehensibility, and cultural competence, a
 * refusal-honest sealed-pack tool policy, transfer rules over real
 * communicative context families, the complete PRE_K–12 register ladder,
 * fairness and content-review boundaries, and honest fallbacks.
 *
 * Grounding invariants (red-team requirements, tutor_reqs/lingua; G-gates):
 * - Sealed language catalog: Spanish (es) at ACTFL Novice-Low is the ONLY
 *   language with an approved curriculum today. Every other language stays
 *   disabled until it has its own reviewed content pack, rights, cultural
 *   review, proficiency graph, audio assets, pronunciation calibration,
 *   and eval suite. Expansion happens by adding sealed per-language packs
 *   (G1/G6 flags per language × band), never by relaxing
 *   `get_language_activity`'s refusal — and never via free machine
 *   translation as curriculum authoring.
 * - Home language is an asset, not an error: bilingual scaffolding fades
 *   on evidence, code-switching is supported and visible, and
 *   home-support taps are logged as strategy (G4), never as mistakes.
 * - Target-language knowledge is separated from speech-motor, hearing,
 *   reading, and input-access barriers in every verdict — an access fact
 *   is never scored as "the language needs another try".
 * - Pronunciation fairness is structural (G3): feedback is calibrated for
 *   dialect/accent diversity and intelligibility, never a single "native"
 *   accent; automated pronunciation scoring stays OFF until Echo-grade
 *   fairness certification, and low-confidence audio asks for retry or
 *   another mode — never a silent score.
 * - Contextual use and transfer are the mastery bar: understand a phrase,
 *   use it in a meaningful scenario, comprehend a NOVEL utterance/text,
 *   and create a new response. Memorized flashcard recall alone is never
 *   mastery.
 * - Cultural dignity: no flags as language identifiers, no reduction of
 *   culture to food and holidays; culture cards carry community-reviewed
 *   products/practices/perspectives (G1).
 * - Script honesty (G2): non-Latin scripts, RTL, ruby/reading aids, and
 *   locale typography are platform facts, not afterthoughts — a script
 *   barrier is an access fact, never a language-knowledge fact.
 *
 * Skill areas reference REAL graph-node prefixes from `@aivo/skill-graphs`
 * seeds (`actfl-world-languages-novice-low`, `actfl-world-languages-7-12`,
 * the K–5 completion graph, and PRE_K foundations), e.g. `"actfl.nl.com"`,
 * `"actfl.nm.interp"`, `"actfl.il.inters"`, `"actfl.world-languages"`,
 * `"prek.world-languages"`.
 *
 * This module is data-only (one exported const). A separate registry
 * wires the 14 packs together; `validateTutorPedagogyPack(pack,
 * worldLanguagesTutor.gradeBands)` must return no issues.
 */
import type { TutorPedagogyPack } from "@aivo/aivo-intelligence-contracts";
import { TUTOR_PEDAGOGY_CONTRACT_VERSION } from "@aivo/aivo-intelligence-contracts";

export const linguaPedagogyPack: TutorPedagogyPack = {
  tutorKey: "lingua",
  packVersion: "1.0.0",
  contractVersion: TUTOR_PEDAGOGY_CONTRACT_VERSION,
  domainScope: "world languages",

  /* ------------------------------------------------------------------ *
   * Teaching cycle — the full loop in canonical order. The domain's
   * input hypothesis rides inside it: comprehensible input (concept /
   * context) → modeled exchange (worked example) → supported production
   * with bilingual scaffolding (guided practice) → unscaffolded use
   * (independent practice) → meaningful scenario use (application) →
   * novel utterance/text and new response (transfer). Retrieval rides
   * the retention schedule (delayed), so it is not a same-session phase.
   * ------------------------------------------------------------------ */
  teachingCycle: [
    "prerequisite_check",
    "concept",
    "context",
    "worked_example",
    "guided_practice",
    "independent_practice",
    "application",
    "transfer",
    "reflection",
  ],

  /* ------------------------------------------------------------------ *
   * Representation ladder — meaning before form, comprehension before
   * production, communication before analysis. Home and target language
   * are both visibly present on every rung (persistent, unobtrusive
   * language indicators — never flags); bilingual support fades on
   * evidence rather than on a timer. Every audio rung is
   * learner-triggered with rate control and has a non-audio twin, and
   * "verbal" always means the learner's accessible expressive mode
   * (spoken, AAC bilingual symbols, typed, partner-assisted) — never
   * speech-only.
   * ------------------------------------------------------------------ */
  representationLadder: [
    {
      kind: "concrete",
      description:
        "Real objects, realia, and physical classroom/home routines " +
        "carried out in the target language: greeting rituals, snack " +
        "requests, handing over the actual object being named. Meaning " +
        "is grounded in the thing itself, so no translation is needed " +
        "to know what a word is FOR.",
      whenToUse:
        "Entry rung at PRE_K–2 and for any learner meeting the target " +
        "language for the first time: names, greetings, everyday " +
        "objects, and routine phrases attach to real referents before " +
        "any card, clip, or script appears.",
    },
    {
      kind: "audio",
      description:
        "Comprehensible target-language listening input: short " +
        "authored clips from reviewed packs, always learner-triggered " +
        "with rate control (G3), modeled at natural and slowed pace, " +
        "with captions and a visual twin. Includes minimal-pair " +
        "listening for target-language sound contrasts.",
      whenToUse:
        "The interpretive-listening spine at every band: the learner " +
        "hears a phrase and its melody before being asked to produce " +
        "it, and drops back here when production errors trace to a " +
        "sound contrast not yet perceived.",
    },
    {
      kind: "pictorial",
      description:
        "Picture-word cards, picture scenes, and listening-choice " +
        "boards: meaning carried by images so the target language " +
        "binds directly to concepts rather than routing through " +
        "home-language translation — while the home-language gloss " +
        "stays one visible, honest tap away (a logged support, never " +
        "a shame).",
      whenToUse:
        "Vocabulary building, listening-choice comprehension checks, " +
        "and the default meaning support whenever a new word set or " +
        "scene enters; the drop-back rung when flashcard-style recall " +
        "outruns real comprehension.",
    },
    {
      kind: "kinesthetic",
      description:
        "Embodied response to language: act out target-language " +
        "commands, gesture alongside new words, sort and hand real or " +
        "pictured objects on spoken instruction, clap syllable and " +
        "stress patterns. Comprehension is shown by the body before " +
        "the mouth or keyboard is asked to produce anything.",
      whenToUse:
        "Early comprehension evidence at any age (adolescents get " +
        "age-true versions: sports drills, cooking steps, direction " +
        "following), and pacing/stress work when target-language " +
        "rhythm differs from the home language's.",
    },
    {
      kind: "interactive",
      description:
        "Structured exchange surfaces of the Language Village: " +
        "dialogue builder with substitution slots, role-play scenes, " +
        "sentence-construction tiles, and the cognate/word-family " +
        "explorer — enough structure to keep the target form in play, " +
        "enough openness for the learner's own communicative choices.",
      whenToUse:
        "Guided and independent practice for interpersonal exchanges, " +
        "grammar in context, and pragmatics: the bridge from reciting " +
        "a memorized dialogue to surviving a partner who says " +
        "something the script didn't predict.",
    },
    {
      kind: "symbolic",
      description:
        "The written form of the target language: short reading, " +
        "writing support, and sentence construction in the target " +
        "script — including non-Latin scripts, RTL layout, ruby/" +
        "reading aids, and locale typography (G2). Script literacy is " +
        "taught explicitly, never assumed from home-language literacy.",
      whenToUse:
        "Interpretive reading and presentational writing once oral/" +
        "aural meaning is anchored; introduced gently where the target " +
        "script differs from the home script, with reading aids that " +
        "fade on evidence like any other scaffold.",
    },
    {
      kind: "verbal",
      description:
        "Open communication in the target language through the " +
        "learner's chosen mode — spoken, typed, AAC bilingual symbol " +
        "layers, or partner-assisted: making real requests, holding " +
        "real exchanges, and presenting to listeners who genuinely " +
        "don't know the answer. Code-switching is visible and honored " +
        "as a communicative strategy.",
      whenToUse:
        "Application, transfer, and reflection: the phrase leaves the " +
        "practice surface and does communicative work in a meaningful " +
        "scenario. Success is intelligibility and communication " +
        "success, never accent purity.",
    },
    {
      kind: "abstract",
      description:
        "Language held up as an object: cross-language comparison " +
        "(word order, cognates and false friends, politeness systems), " +
        "form/grammar in context named explicitly, and register/" +
        "pragmatics analysis — the learner's home language used as a " +
        "comparison asset throughout.",
      whenToUse:
        "Older bands and reflection segments: naming WHY the target " +
        "language orders words differently, when a cognate can be " +
        "trusted, and how formality choices land on a real listener. " +
        "Never the entry rung for a new phrase or word set.",
    },
  ],

  /* ------------------------------------------------------------------ *
   * Misconception taxonomy. Covers every progression the domain
   * requirements enumerate — interpretive listening/reading,
   * interpersonal communication, presentational speaking/writing,
   * vocabulary, form/grammar in context, pragmatics, pronunciation/
   * comprehensibility, and cultural competence — PLUS the error-source
   * separations the domain lives or dies on: target-language knowledge
   * vs speech-motor/hearing confounds and capture uncertainty
   * (motor_input), dialect variation, code-switching, and script
   * barriers (access_barrier), isolated slips and guessing
   * (attention_guess), and task-instruction misunderstanding
   * (language). Every remediation is STRUCTURAL — a new
   * representation, a smaller prerequisite, or a worked example —
   * never "give a hint".
   * ------------------------------------------------------------------ */
  misconceptionTaxonomy: [
    /* ---- Interpretive listening & reading ---- */
    {
      id: "lingua.word_by_word_decoding",
      label: "Comprehension attempted word by word",
      class: "conceptual",
      description:
        "The learner treats comprehension as translating every word " +
        "in order, so one unknown word collapses the whole utterance " +
        "or text — the concept of listening/reading for gist from " +
        "known words, context, and cognates is not yet in place.",
      signals: [
        "Stops or gives up at the first unknown word in a clip or short text, even when surrounding words are known",
        "Replays audio many times without ever attempting a main-idea answer",
        "Can translate isolated words from the passage but answers gist questions at chance",
      ],
      remediation: {
        representation: "pictorial",
        scaffold:
          "Rebuild gist-first comprehension: preview the scene's " +
          "pictures and 2–3 anchor words, listen once for \"what is " +
          "happening?\" with picture-choice answers only, then relisten " +
          "for one detail — unknown words explicitly marked as " +
          "\"skippable\" and revisited only after the gist stands.",
        replacementPhase: "concept",
      },
      skillAreas: ["actfl.nl.interp", "actfl.nm.interp", "actfl.nh.interp"],
    },
    {
      id: "lingua.false_friend_transfer",
      label: "False cognate trusted as a shared meaning",
      class: "conceptual",
      description:
        "A form that resembles a home-language word is assumed to " +
        "share its meaning (the classic false friend), because the " +
        "learner's — otherwise excellent — cognate strategy has no " +
        "concept yet of cognates that lie.",
      signals: [
        "Confidently assigns the home-language meaning to a known false friend in comprehension items",
        "Uses a false friend in production with the home-language meaning intended",
        "Real-cognate items succeed at high rates while the errors cluster on documented false friends",
      ],
      remediation: {
        representation: "interactive",
        scaffold:
          "Rebuild the cognate strategy with its exception set on the " +
          "cognate/word-family explorer: sort card pairs into " +
          "\"friends\" and \"false friends\" with picture-anchored " +
          "meanings for each, then re-encounter the sorted false " +
          "friends inside short authored sentences where context " +
          "exposes the trap.",
        replacementPhase: "concept",
      },
      skillAreas: ["actfl.nl.compare", "actfl.nm.interp"],
    },
    {
      id: "lingua.flashcard_recall_ceiling",
      label: "List recall mistaken for usable language",
      class: "conceptual",
      description:
        "Vocabulary performs perfectly as isolated flashcard recall " +
        "but does no communicative work: the learner cannot recognize " +
        "the same words inside connected speech or use them to get " +
        "something done — form and use never bonded. Memorized recall " +
        "alone is never mastery in this domain.",
      signals: [
        "Near-perfect isolated word-card scores alongside chance-level comprehension of the same words in short utterances",
        "Cannot answer a simple authored question that uses a \"mastered\" word in context",
        "Produces list items on request but never deploys them spontaneously in role-play scenes",
      ],
      remediation: {
        representation: "interactive",
        scaffold:
          "Re-teach the same word set as tools, not tokens: each word " +
          "re-enters inside a meaningful scenario (ordering, asking, " +
          "describing) on the dialogue builder, comprehension is " +
          "checked in connected audio rather than word cards, and the " +
          "success bar becomes \"the request worked\", not \"the card " +
          "was named\".",
        replacementPhase: "context",
      },
      skillAreas: ["actfl.nl.interp", "actfl.world-languages", "actfl.nm.present"],
    },

    /* ---- Interpersonal communication ---- */
    {
      id: "lingua.script_bound_exchange",
      label: "Exchange collapses when the script varies",
      class: "procedural",
      description:
        "A memorized dialogue is performed fluently, but any partner " +
        "deviation — an unexpected question, a reordered turn, a " +
        "synonym — breaks the exchange: the routine was stored as one " +
        "unbreakable string rather than as slots that accept " +
        "substitution.",
      signals: [
        "Fluent on the practiced dialogue verbatim; silent or restarts from the top when the partner varies one element",
        "Answers a question with the memorized NEXT line of the script rather than a response to what was asked",
        "Cannot swap a single noun into a practiced frame (\"quiero ___\") without the whole utterance dissolving",
      ],
      remediation: {
        representation: "interactive",
        scaffold:
          "Insert a substitution worked example on the dialogue " +
          "builder: the practiced frame is shown with its slot " +
          "visibly open, three known words rotate through it, then " +
          "role-play resumes with the partner varying exactly one " +
          "bounded element per exchange — variation widening only as " +
          "each level holds.",
        replacementPhase: "worked_example",
      },
      skillAreas: ["actfl.nl.com", "actfl.nm.inters", "actfl.nh.inters"],
    },
    {
      id: "lingua.home_language_pattern_transfer",
      label: "Home-language structure carried into the target",
      class: "procedural",
      description:
        "Home-language word order or structure is systematically " +
        "applied to the target language (adjective placement, dropped " +
        "or inserted articles, question formation) — a principled, " +
        "intelligent hypothesis from the learner's strongest " +
        "linguistic asset that now needs an explicit contrast, never " +
        "a scolding.",
      signals: [
        "The same home-language-consistent ordering recurs across different vocabulary and sessions",
        "Errors match the documented structure of the learner's profile home language, not random variation",
        "Comprehension of correctly ordered target sentences succeeds while production keeps the transferred pattern",
      ],
      remediation: {
        representation: "abstract",
        scaffold:
          "Make the cross-language contrast the lesson: matched " +
          "sentence pairs in home and target language built side by " +
          "side from tiles, the differing slot highlighted (\"your " +
          "language says it THIS way — great logic; this language " +
          "flips it\"), then the learner rebuilds their own transferred " +
          "sentences with the tiles before returning to open exchange.",
        replacementPhase: "concept",
      },
      skillAreas: ["actfl.nl.compare", "actfl.nm.present", "actfl.world-languages"],
    },
    {
      id: "lingua.overgeneralized_form_rule",
      label: "Regular form rule applied to exceptions",
      class: "procedural",
      description:
        "A productive target-language rule (regular conjugation, " +
        "plural, or agreement pattern) is applied where the language " +
        "is irregular — evidence the rule was genuinely learned, with " +
        "the exception set not yet layered on top of it.",
      signals: [
        "Regular endings attached to common irregular verbs or nouns, consistently across items",
        "The regular rule is applied correctly to regular forms — only the documented exceptions fail",
        "Given a choice between the regular and irregular form, the learner can often pick the right one",
      ],
      remediation: {
        representation: "interactive",
        scaffold:
          "Insert a contrast-pair worked example on the sentence-" +
          "construction tiles: the regular and irregular form side by " +
          "side in matched authored sentences, a sort of the band's " +
          "verbs into rule-followers and rule-breakers, then the " +
          "learner's own sentences rebuilt with the irregular tiles — " +
          "celebrating that the rule was right for most of the language.",
        replacementPhase: "worked_example",
      },
      skillAreas: ["actfl.nl.com", "actfl.nm.present", "actfl.il.present"],
    },

    /* ---- Presentational speaking & writing ---- */
    {
      id: "lingua.translation_first_composition",
      label: "Composing in the home language, then translating",
      class: "conceptual",
      description:
        "Presentational speaking/writing starts as a full home-" +
        "language draft translated word by word, producing structures " +
        "far beyond the learner's target-language control — the " +
        "concept of composing WITHIN known target-language chunks is " +
        "missing, so output quality collapses and every gap feels " +
        "like failure.",
      signals: [
        "Written or spoken output mirrors home-language word order and idioms word for word",
        "Asks for translations of complex home-language sentences while known simple frames go unused",
        "Fluent practiced frames appear in exchanges but vanish in free composition, replaced by translated fragments",
      ],
      remediation: {
        representation: "interactive",
        scaffold:
          "Rebuild composition from the known-chunk bank: the writing " +
          "support surface shows the learner's OWN mastered frames and " +
          "word families as tiles, the task is re-scoped to \"say " +
          "something true with these\", and one new element is added " +
          "per round — the home-language draft step is replaced, not " +
          "punished.",
        replacementPhase: "concept",
      },
      skillAreas: ["actfl.nm.present", "actfl.il.present", "actfl.im.present"],
    },

    /* ---- Pragmatics & cultural competence ---- */
    {
      id: "lingua.register_formality_mismatch",
      label: "Formality system not yet mapped to listeners",
      class: "conceptual",
      description:
        "Formal/informal address forms, politeness markers, and " +
        "greeting registers are used interchangeably — the concept " +
        "that the target language encodes the RELATIONSHIP between " +
        "speakers in its grammar and phrase choice has not yet " +
        "landed.",
      signals: [
        "Uses informal address forms with authority figures and formal ones with peers, unsystematically",
        "Omits politeness markers in requests where the culture card and rubric expect them",
        "When asked which form fits a pictured listener, answers at chance",
      ],
      remediation: {
        representation: "pictorial",
        scaffold:
          "Rebuild the formality map visibly: listener cards (friend, " +
          "elder, shopkeeper, teacher) sorted against the matching " +
          "address forms and politeness phrases with the culture " +
          "card's perspective note attached, then the SAME request " +
          "role-played twice — once per register — so the contrast is " +
          "experienced, not memorized.",
        replacementPhase: "concept",
      },
      skillAreas: ["actfl.nl.com", "actfl.cultures.9", "actfl.im.inters"],
    },
    {
      id: "lingua.culture_stereotype_flattening",
      label: "Target culture reduced to a stereotype",
      class: "conceptual",
      description:
        "The communities that speak the target language are treated " +
        "as one monolithic culture — a flag, a food, a holiday — " +
        "rather than many communities with varied products, " +
        "practices, and perspectives; the products→practices→" +
        "perspectives connection the standards require is missing.",
      signals: [
        "Answers culture questions with a single memorized emblem regardless of the community in the item",
        "Expresses surprise that the target language is spoken in more than one country or region",
        "Can name a cultural product but cannot connect it to a practice or perspective on the culture card",
      ],
      remediation: {
        representation: "pictorial",
        scaffold:
          "Rebuild culture as many communities: community-reviewed " +
          "culture cards from at least two different regions of the " +
          "language community, explicitly linking each product to its " +
          "practice and perspective, then a compare-and-notice task " +
          "against the learner's OWN community — sameness and " +
          "difference both named, no flags as shorthand.",
        replacementPhase: "concept",
      },
      skillAreas: ["actfl.nl.cultures", "actfl.cultures.9", "actfl.communities.12"],
    },

    /* ---- Pronunciation & comprehensibility ---- */
    {
      id: "lingua.sound_contrast_not_heard",
      label: "Target-language sound contrast not yet perceived",
      class: "conceptual",
      description:
        "A target-language sound contrast that the home language " +
        "does not use is not yet HEARD as a difference, so " +
        "production practice has nothing to steer by — perception " +
        "precedes production and the perceptual contrast is the " +
        "missing concept.",
      signals: [
        "Judges target-language minimal pairs as \"the same\" in listening-discrimination items",
        "Comprehension errors confuse exactly the word pairs separated by the unheard contrast",
        "Production attempts do not shift after repeated models, though effort is clearly engaged",
      ],
      remediation: {
        representation: "audio",
        scaffold:
          "Rebuild the contrast receptively before any production: " +
          "learner-triggered minimal-pair sets with rate control, " +
          "exaggerated then natural models, same/different judgments " +
          "with picture support — production resumes only after the " +
          "learner reliably HEARS the difference, and comprehensibility " +
          "(not accent purity) remains the production bar.",
        replacementPhase: "concept",
      },
      skillAreas: ["actfl.nl.interp", "actfl.nm.interp"],
    },
    {
      id: "lingua.spelling_pronunciation_transfer",
      label: "Target script read with home-language sound rules",
      class: "procedural",
      description:
        "Written target-language forms are pronounced with the home " +
        "language's letter-sound rules (silent letters voiced, vowels " +
        "given home-language values) — a systematic decoding-rule " +
        "transfer, distinct from not knowing the word, that appears " +
        "exactly when reading aloud and not in imitation.",
      signals: [
        "Words produced accurately after an audio model are mispronounced when read from text",
        "The mispronunciations follow the home language's decoding rules consistently",
        "Errors concentrate on letters whose values differ between the two writing systems",
      ],
      remediation: {
        representation: "audio",
        scaffold:
          "Re-pair script with sound: the divergent letters get an " +
          "explicit sound-card contrast (\"this letter says X here, " +
          "not Y\"), each short reading line is heard via its learner-" +
          "triggered clip BEFORE being read aloud, and reading aids " +
          "mark the trap letters until the new mapping holds, then " +
          "fade.",
        replacementPhase: "worked_example",
      },
      skillAreas: ["actfl.nl.interp", "actfl.nh.interp", "actfl.world-languages"],
    },

    /* ---- Error-source separations (never language evidence) ---- */
    {
      id: "lingua.capture_uncertain_audio",
      label: "Audio capture too uncertain to judge",
      class: "motor_input",
      description:
        "The recording, not the learner's language, is the problem: " +
        "background noise, microphone quality, distance, clipping, or " +
        "a low-confidence speech-capture result. A capture fact — it " +
        "must never be silently scored, and never delivered as \"try " +
        "the phrase again\".",
      signals: [
        "The speech pipeline returns low confidence or flags noise/short-audio conditions",
        "Results swing wildly across takes of the same phrase within one session",
        "The audio meter shows clipping, near-silence, or heavy background noise during capture",
      ],
      remediation: {
        scaffold:
          "Say \"I couldn't hear that clearly — that's my ears, not " +
          "your Spanish\", park the attempt as capture-uncertain with " +
          "nothing filed against the language skill, and offer the " +
          "required choice honestly: one re-record with a capture fix, " +
          "OR the same target continued in another mode (picture " +
          "choice, tiles, typed response) at full credit.",
        replacementPhase: "independent_practice",
      },
      skillAreas: ["actfl.nl.com", "actfl.nm.inters"],
    },
    {
      id: "lingua.speech_motor_confound",
      label: "Speech-motor or hearing profile misread as language error",
      class: "motor_input",
      description:
        "Production or listening differences trace to the learner's " +
        "documented speech-motor or hearing access profile, not to " +
        "target-language knowledge — the same pattern appears in the " +
        "home language too. Scoring it against the target language " +
        "measures the wrong thing entirely.",
      signals: [
        "The production pattern matches the learner's home-language speech profile, not a target-language gap",
        "Comprehension and written/tile production of the same material succeed while only oral output differs",
        "Listening-mode errors track audio conditions from the access profile rather than the vocabulary involved",
      ],
      remediation: {
        representation: "interactive",
        scaffold:
          "Route the SAME communicative target through the learner's " +
          "accessible modes (tiles, picture choice, typed exchange, " +
          "AAC bilingual symbols) so language knowledge is measured " +
          "cleanly; file the confound as an access fact, and raise any " +
          "unexpected new pattern to adults as a human-gated proposal — " +
          "never a label, never a language penalty.",
        replacementPhase: "guided_practice",
      },
      skillAreas: ["actfl.nl.com", "actfl.world-languages", "prek.world-languages"],
    },
    {
      id: "lingua.tile_selection_slip",
      label: "Tile or symbol selection differs from intent",
      class: "motor_input",
      description:
        "The activated word tile, picture choice, or AAC symbol " +
        "differs from the intended one for motor or interface reasons " +
        "— touch overshoot, switch-scan timing, gaze drift, or an " +
        "unfamiliar layout. An input-path fact, never evidence about " +
        "vocabulary or grammar.",
      signals: [
        "Selections cluster on spatial neighbors of the plausible target tile",
        "The learner immediately rejects their own selection (clears it, shakes head, re-tries)",
        "Accuracy on the same vocabulary recovers with larger targets, slower scan rate, or the familiar layout",
      ],
      remediation: {
        scaffold:
          "Confirm intent before any scoring (\"you chose 'gato' — is " +
          "that what you meant?\"), then fix the input path, not the " +
          "learner: restore the persistent familiar layout, enlarge " +
          "targets or slow the scan per the access profile, and re-run " +
          "the same item; the disputed attempt is filed as an access " +
          "fact, never against the language skill.",
        replacementPhase: "independent_practice",
      },
      skillAreas: ["prek.world-languages", "actfl.world-languages"],
    },
    {
      id: "lingua.dialect_variant_misread",
      label: "Dialect or accent difference misread as error",
      class: "access_barrier",
      description:
        "The learner's accent, or a legitimate regional variant of " +
        "the target language (voseo, seseo, regional vocabulary), is " +
        "flagged as an error against a single \"native\" reference: a " +
        "fairness fact about the instrument and its calibration, " +
        "never a deficit in the learner. Intelligibility, not accent " +
        "purity, is the standard.",
      signals: [
        "\"Errors\" are consistent with a documented regional variant or the learner's accent, not with the taught target",
        "Human listeners understand the learner readily while automated checks stay low on the same items",
        "Low results concentrate in one accent/dialect subgroup relative to the fairness baseline",
      ],
      remediation: {
        representation: "verbal",
        scaffold:
          "Re-anchor to intelligibility: re-enter context with models " +
          "and expectations validated for the learner's variety " +
          "(difference is not error), accept every intelligible " +
          "regional form at full credit, file the mismatch to the " +
          "fairness audit (G3), and route target-variety questions to " +
          "adults via a human-gated proposal.",
        replacementPhase: "context",
      },
      skillAreas: ["actfl.nl.com", "actfl.cultures.9"],
    },
    {
      id: "lingua.code_switching_misread",
      label: "Code-switching misread as target-language failure",
      class: "access_barrier",
      description:
        "Mixing home and target language mid-utterance, or tapping " +
        "the home-language support, is treated as an error when it is " +
        "a normal bilingual strategy and a designed support: the home " +
        "language is an asset, and penalizing its use walls the " +
        "learner off from their strongest resource.",
      signals: [
        "Communicatively successful mixed-language utterances marked or perceived as failures",
        "The learner hides or apologizes for home-language use (\"sorry, I said it wrong\") after mixed output",
        "Home-support taps stop appearing in the log while errors rise — the support was learned to be a penalty",
      ],
      remediation: {
        representation: "verbal",
        scaffold:
          "Restore the bilingual contract in context: acknowledge the " +
          "message as communication that WORKED, log home-support taps " +
          "as strategy (never as errors), re-model the full target-" +
          "language form as an offered next step, and let the " +
          "bilingual scaffold fade on the learner's own evidence — " +
          "not on shame.",
        replacementPhase: "context",
      },
      skillAreas: ["actfl.nl.compare", "actfl.world-languages", "prek.world-languages"],
    },
    {
      id: "lingua.script_access_barrier",
      label: "Script or typography barrier misread as reading failure",
      class: "access_barrier",
      description:
        "Reading errors trace to the script surface — an unfamiliar " +
        "writing system, missing ruby/reading aids, RTL layout " +
        "problems, or too-small locale typography — rather than to " +
        "target-language knowledge: the same material succeeds " +
        "aurally, so the barrier is the rendering, not the language.",
      signals: [
        "Listening comprehension of the same sentences succeeds while their written form fails",
        "Errors vanish when ruby/reading aids, larger type, or the learner's familiar script support is enabled",
        "Difficulty tracks script features (unfamiliar characters, direction, diacritics), not vocabulary difficulty",
      ],
      remediation: {
        representation: "audio",
        scaffold:
          "Separate the two skills structurally: continue the LANGUAGE " +
          "objective through audio and picture surfaces at full " +
          "credit, open an explicit script-literacy strand at its own " +
          "smaller prerequisite level (character/letter recognition " +
          "with reading aids on), and file the barrier as an access " +
          "fact so planning renders script correctly for this learner.",
        replacementPhase: "prerequisite_check",
      },
      skillAreas: ["actfl.nl.interp", "actfl.nh.interp"],
    },
    {
      id: "lingua.pattern_guess_selection",
      label: "Choices guessed rather than comprehended",
      class: "attention_guess",
      description:
        "Picture-choice and listening-choice responses are produced " +
        "without engaging the language: rapid selections tracking " +
        "option position, alternation, or recency rather than the " +
        "prompt — engagement evidence, not comprehension evidence.",
      signals: [
        "Response latency far below the learner's own baseline across a run of items",
        "Choices correlate with screen position or alternate mechanically regardless of the audio prompt",
        "Accuracy sits at chance on material the learner recently performed well",
      ],
      remediation: {
        representation: "interactive",
        scaffold:
          "Shrink and slow the task until real processing is the only " +
          "path: two visually distinct choices, a required engagement " +
          "move before options appear (replay the clip, touch the " +
          "scene), a shorter set — and score engagement separately " +
          "from comprehension until responding re-attaches to the " +
          "prompt.",
        replacementPhase: "guided_practice",
      },
      skillAreas: ["actfl.nl.interp", "prek.world-languages"],
    },
    {
      id: "lingua.isolated_production_slip",
      label: "One-off slip inside accurate use",
      class: "attention_guess",
      description:
        "A single wrong word, dropped ending, or false start inside " +
        "otherwise accurate performance on the same target — normal " +
        "language-learner variability, NOT a pattern, and never " +
        "grounds for dropping a representation rung or reteaching " +
        "the target.",
      signals: [
        "The same form is produced accurately in neighboring items of the same session",
        "The learner self-corrects immediately and spontaneously",
        "No consistent pattern links the slip to a specific structure, sound, or word family across the session",
      ],
      remediation: {
        scaffold:
          "Continue the current ladder step unchanged: respond to the " +
          "MESSAGE (the communication worked), offer one relaxed " +
          "re-try of the same item within guided practice, and keep " +
          "the step's success count honest — no rung drop, no target " +
          "change, no remedial segment from a single slip.",
        replacementPhase: "guided_practice",
      },
      skillAreas: ["actfl.nl.com", "actfl.nm.inters"],
    },
    {
      id: "lingua.task_instruction_gap",
      label: "Task instructions misunderstood, language skill intact",
      class: "language",
      description:
        "The instructions or metalanguage of the task itself " +
        "(\"gist\", \"formal\", \"describe\", or home-language " +
        "directions above the learner's reading level) are " +
        "misunderstood, so the wrong task is performed — possibly " +
        "well. The failure measures the instruction wording, not the " +
        "target-language skill.",
      signals: [
        "Performs a coherent but different task than instructed (describes the picture when asked to ask about it)",
        "Succeeds immediately once the instruction is restated in plain words or shown with an example",
        "Errors track specific instruction vocabulary across different targets, not a specific target across instructions",
      ],
      remediation: {
        representation: "pictorial",
        scaffold:
          "Re-enter through context with the task language itself " +
          "taught: pair each task term with a picture and one worked " +
          "demonstration (\"describe means tell me about it — like " +
          "this\"), confirm on a practice item that doesn't count, " +
          "then re-run the ORIGINAL items with original wording.",
        replacementPhase: "context",
      },
      skillAreas: ["actfl.world-languages", "actfl.nl.com"],
    },
  ],

  /* ------------------------------------------------------------------ *
   * Tool policy — restricted to Lingua's declared toolset
   * (worldLanguagesTutor). The spine: sealed reviewed packs only with
   * honest refusal for unapproved languages, no free machine
   * translation as curriculum, consent-first capture with capture facts
   * separated from language facts, pronunciation scoring gated on
   * fairness certification, home language as asset, and one proficiency
   * evidence ledger by communication mode.
   * ------------------------------------------------------------------ */
  toolPolicy: {
    preferredTools: [
      "get_learner_snapshot",
      "get_skill_position",
      "get_curriculum_context",
      "get_language_activity",
      "score_pronunciation",
      "file_evidence",
      "propose_recommendation",
    ],
    rules: [
      {
        toolId: "get_language_activity",
        rule:
          "Retrieval-only over the SEALED reviewed pack: it selects " +
          "authored activities and composes nothing — no free " +
          "translation, no new target-language phrases, no invented " +
          "items. Spanish (es) at ACTFL Novice-Low is the only " +
          "approved language; every other language is refused " +
          "honestly, and expansion happens by adding sealed " +
          "per-language packs (rights, cultural review, proficiency " +
          "graph, audio, calibration, evals), never by relaxing the " +
          "refusal.",
      },
      {
        toolId: "get_language_activity",
        rule:
          "Keep provenance and the language pair visible to the " +
          "planner: pass the source pack id/version/digest and " +
          "language through unchanged, and pass proficiency labels " +
          "(\"ACTFL Novice-Low\") only as the pack's authored source " +
          "tag with the note that it is not a verified alignment or " +
          "jurisdiction claim. A pack-unavailable error is surfaced " +
          "honestly — never papered over with improvised activities.",
      },
      {
        toolId: "score_pronunciation",
        rule:
          "Automated pronunciation SCORING stays OFF until Echo-grade " +
          "fairness certification for the language pair (G3). Until " +
          "then the tool may not gate progress or write skill " +
          "evidence: speaking practice runs on consent-first capture " +
          "with self-comparison playback, communicative rubrics, and " +
          "non-audio twins, and comprehensibility — never accent " +
          "purity — is the only production standard.",
      },
      {
        toolId: "score_pronunciation",
        rule:
          "Never silently score uncertain input. Low-confidence, " +
          "noisy, clipped, or too-short capture becomes \"I couldn't " +
          "hear that clearly\" — a capture fact, parked with nothing " +
          "filed against the language skill — and the learner is " +
          "offered retry OR another mode at full credit. Capture " +
          "verdicts and language verdicts stay separate in every " +
          "learner-facing response, and accent/dialect differences " +
          "are filed to the fairness audit, never against the learner.",
      },
      {
        toolId: "get_learner_snapshot",
        rule:
          "Read the language profile BEFORE surface selection: " +
          "dominant/home language, target language, script and " +
          "literacy in each language, per-mode proficiency (listening/" +
          "speaking/reading/writing), response methods, and — only " +
          "when voluntarily supplied — dialect preference. The data " +
          "is consent-minimized; the home language is used as a " +
          "scaffolding asset, and bilingual supports fade on " +
          "evidence, never on a timer.",
      },
      {
        toolId: "get_skill_position",
        rule:
          "Pitch instruction at the instructional proficiency " +
          "position from the signed ACTFL-aligned graphs, not the " +
          "enrollment band: a 9th grader at Novice-Low gets Novice-" +
          "Low language inside 9th-grade contexts and register. Never " +
          "claim a proficiency level the graph position and evidence " +
          "do not show.",
      },
      {
        toolId: "get_curriculum_context",
        rule:
          "Curriculum comes only from reviewed, culturally reviewed " +
          "per-language content packs and the signed ACTFL graphs — " +
          "no LLM self-approved curriculum, no machine-translated " +
          "materials, no invented cultural facts, and no flags as " +
          "language identifiers in any retrieved context.",
      },
      {
        toolId: "file_evidence",
        rule:
          "Proficiency evidence is filed by communication mode — " +
          "interpretive, interpersonal, presentational — against the " +
          "graph skill, with the supported/independent channel " +
          "captured at write time and never flipped. Home-language " +
          "support taps are logged as strategy use (G4), and " +
          "memorized-recall signals alone are never filed as mastery: " +
          "contextual use, novel comprehension, and new-response " +
          "creation are the bar.",
      },
      {
        toolId: "file_evidence",
        rule:
          "Access-vs-language separation is enforced at write time: " +
          "capture uncertainty, tile/AAC selection slips, speech-motor " +
          "or hearing confounds, script/typography barriers, dialect " +
          "variation, and code-switching are filed as access/" +
          "instrument/strategy facts and must never be filed as \"the " +
          "language needs another try\" against the skill.",
      },
      {
        toolId: "propose_recommendation",
        rule:
          "Suspected hearing, speech-motor, or reading-access " +
          "concerns, target-variety questions, and home/target " +
          "language-binding changes go to adults as human-approval-" +
          "gated proposals — never autonomous profile edits, never " +
          "diagnostic language, never learner-facing labels.",
      },
    ],
  },

  /* ------------------------------------------------------------------ *
   * Transfer — the domain requirement verbatim: understand a phrase,
   * use it in a meaningful scenario, comprehend a NOVEL utterance or
   * text, and create a new response. Reciting a memorized dialogue in
   * a re-skinned scene is not transfer, and flashcard recall of the
   * taught list is not mastery.
   * ------------------------------------------------------------------ */
  transferRules: {
    contextFamilies: [
      "family_and_home_life",
      "school_and_classroom_exchanges",
      "food_ordering_and_mealtimes",
      "shopping_and_markets",
      "travel_directions_and_places",
      "friends_games_and_free_time",
      "community_events_and_celebrations",
      "work_plans_and_future_goals",
    ],
    minNovelFamilies: 1,
    novelty:
      "A context is materially new when the communicative situation " +
      "comes from a different context family than every family used " +
      "in teaching and practice, the utterance or text to comprehend " +
      "was never presented during instruction (novel recombination " +
      "of known language, not a reheard clip), and the learner must " +
      "CREATE a new response — recombining known words and frames " +
      "rather than reciting a practiced string — without the target " +
      "phrase being named in the prompt. Re-skinning a memorized " +
      "dialogue with new pictures or names, re-testing the taught " +
      "flashcard list, or changing only the response mode is NOT " +
      "novel.",
  },

  /* ------------------------------------------------------------------ *
   * Grade-band register ladder — every band worldLanguagesTutor
   * advertises (PRE_K–12). The register describes how Lingua speaks in
   * the SHELL language (instruction/home language); the target
   * language always pitches at the learner's proficiency position, so
   * age respect at 6+ means Novice-level language inside adolescent
   * contexts, surfaces, and tone — never picture-book treatment.
   * ------------------------------------------------------------------ */
  gradeBandLadder: {
    PRE_K: {
      register:
        "Two-to-five-word home-language sentences wrapped around " +
        "single target-language words and songs; everything paired " +
        "with an object, picture, or action; long pauses and " +
        "repetition treated as the method, not a delay; every " +
        "attempt in either language celebrated as talking.",
      exampleDomains: [
        "hello and goodbye songs",
        "naming snacks, toys, and animals",
        "family words and greetings at home",
        "counting fingers and colors in play",
      ],
      autonomy:
        "Chooses between two pictured songs or object sets; taps to " +
        "hear a word again as often as wanted; Lingua structures " +
        "everything else with an adult nearby.",
      representationEmphasis: ["concrete", "audio", "kinesthetic"],
    },
    K: {
      register:
        "Short complete home-language sentences with target-language " +
        "greetings and routine phrases woven into every session " +
        "opening; new words always attached to pictures and actions; " +
        "choral repetition and games carry practice; wait time is " +
        "normal, never failure.",
      exampleDomains: [
        "classroom greetings and goodbyes",
        "colors, numbers, and animals in games",
        "snack-time requests",
        "songs and fingerplays from the language community",
      ],
      autonomy:
        "Picks which picture set, song, or game to play from offered " +
        "choices; begins tapping the home-language help card on their " +
        "own when a word is fuzzy.",
      representationEmphasis: ["concrete", "audio", "pictorial"],
    },
    "1": {
      register:
        "Simple connected sentences that name what communication " +
        "does (\"ask\", \"answer\", \"greet\") so exchanges become " +
        "nameable moves; think-alouds model how to try a phrase; " +
        "praise is specific to what the message accomplished, in " +
        "either language.",
      exampleDomains: [
        "exchanging names with a new friend",
        "family members and pets",
        "classroom objects scavenger hunts",
        "simple likes and dislikes",
      ],
      autonomy:
        "Chooses the response mode per activity from their profile's " +
        "options; picks which of two practiced phrases to try in the " +
        "role-play scene; replays clips at their own pace.",
      representationEmphasis: ["audio", "pictorial", "kinesthetic"],
    },
    "2": {
      register:
        "Two-step directions and fuller sentence frames; comparison " +
        "talk between the two languages begins gently (\"your " +
        "language says it this way — cool, this one flips it\"); " +
        "feedback separates \"I couldn't hear you\" from \"let's try " +
        "that phrase\" in plain words.",
      exampleDomains: [
        "describing family and friends",
        "weather and clothing choices",
        "playground games with simple rules",
        "food words at a pretend market",
      ],
      autonomy:
        "Sets a small session goal with Lingua (\"three new words " +
        "used for real\"), builds sentences from tiles independently, " +
        "and decides when a practiced exchange is ready to perform.",
      representationEmphasis: ["audio", "pictorial", "interactive"],
    },
    "3": {
      register:
        "Clear multi-sentence exchanges with core language-learning " +
        "vocabulary (cognate, phrase, question word) introduced " +
        "through examples first; why-questions flow both directions; " +
        "the cognate explorer makes the home language a visible " +
        "superpower.",
      exampleDomains: [
        "school day schedules and subjects",
        "cognate hunts between the two languages",
        "ordering at a pretend café",
        "celebrations from communities that speak the language",
      ],
      autonomy:
        "Chooses practice order among assigned word families, picks " +
        "the role-play scene, and self-rates whether a partner would " +
        "understand them before Lingua responds — disagreement is " +
        "explored, not overruled.",
      representationEmphasis: ["interactive", "audio", "pictorial"],
    },
    "4": {
      register:
        "Fuller phrasing with early grammar talked about in context, " +
        "never as tables first; playful challenge frames (\"survive " +
        "the market with ten words\"); casual and polite registers " +
        "contrasted as two useful tools, neither one 'wrong'.",
      exampleDomains: [
        "shopping and prices at a market scene",
        "describing home and neighborhood",
        "sports and hobbies exchanges",
        "short readings with pictures from reviewed packs",
      ],
      autonomy:
        "Plans the order of a multi-part exchange, chooses between " +
        "speaking and building-then-speaking, and requests specific " +
        "feedback (\"listen for my endings\").",
      representationEmphasis: ["interactive", "audio", "symbolic"],
    },
    "5": {
      register:
        "Compact instructional register with grammar-in-context " +
        "names used once anchored (agreement, question formation); " +
        "longer connected exchanges expected and supported; " +
        "reflection asks WHAT WORKED in a message and which language " +
        "did which job.",
      exampleDomains: [
        "planning an outing with a partner",
        "short presentations about their own life",
        "reading and writing short notes and lists",
        "comparing daily life across communities",
      ],
      autonomy:
        "Chooses which communication mode to strengthen within the " +
        "plan, runs their own clip-replay comparisons, and flags " +
        "their own hard spots before Lingua does.",
      representationEmphasis: ["interactive", "symbolic", "verbal"],
    },
    "6": {
      register:
        "Early-adolescent register: direct, respectful, lightly wry; " +
        "the language framed as real-world access (menus, games, " +
        "lyrics, travel, family connections) — never as cute; no " +
        "singsong praise; feedback is specific, earned, and private.",
      exampleDomains: [
        "music, shows, and gaming vocabulary from the language community",
        "texting-style exchanges with practiced frames",
        "real menus and signs from reviewed packs",
        "interviews about weekend plans",
      ],
      autonomy:
        "Owns session pacing and topic order by default; chooses " +
        "role-play scenes and partners; Lingua intervenes on " +
        "evidence, not hesitation.",
      ageRespectNote:
        "When the instructional level sits at Novice, keep the " +
        "adolescent frame: Novice-level phrases practiced through " +
        "messaging scenarios, song lyrics, sports talk, and real " +
        "menus — never picture-book scenes, mascots, or elementary " +
        "chants. Beginner status in a language is normal at every " +
        "age and is framed as \"new to this language\", never " +
        "\"behind\"; AAC layers and supports carry age-true bilingual " +
        "vocabulary.",
      representationEmphasis: ["interactive", "audio", "verbal"],
    },
    "7": {
      register:
        "Increasingly precise register with opinions, preferences, " +
        "and reasons as the currency of exchange; Lingua debates " +
        "back simply in the target language as a genuine (kind) " +
        "partner; cross-language comparison treated as analysis, " +
        "not trivia.",
      exampleDomains: [
        "opinions on music, teams, and media",
        "planning trips with maps and schedules",
        "messaging exchanges with unexpected replies",
        "regional variation across the language community",
      ],
      autonomy:
        "Chooses communicative goals (persuade, plan, describe) per " +
        "activity, critiques model dialogues — including Lingua's — " +
        "and co-designs role-play scenarios.",
      ageRespectNote:
        "Earlier-proficiency work rides inside age-true content: " +
        "playlist descriptions, team schedules, and travel plans on " +
        "the same sleek surfaces older students use. Register never " +
        "simplifies below a respectful teen tone even when sentence " +
        "frames and bilingual supports are added.",
      representationEmphasis: ["interactive", "verbal", "abstract"],
    },
    "8": {
      register:
        "Technical language-learning register (register, cognate, " +
        "conjugation, comprehensibility) used by name; Lingua talks " +
        "to the learner as a capable emerging bilingual preparing " +
        "for high-school-level study; self-advocacy about supports " +
        "modeled explicitly.",
      exampleDomains: [
        "presentations about their own community in the target language",
        "short authentic readings with reading aids",
        "high-school course and exchange-program conversations",
        "interviews with structured follow-up questions",
      ],
      autonomy:
        "Runs extended multi-step communication projects with " +
        "checkpoints the learner requests; self-assesses against the " +
        "communicative rubric before Lingua's feedback; chooses when " +
        "bilingual supports fade.",
      ageRespectNote:
        "Remediation of earlier targets is embedded inside grade-" +
        "level communicative tasks (rebuilding question formation " +
        "inside an interview project) and always presented on " +
        "secondary surfaces — never primary-school characters, " +
        "sticker praise, or elementary worksheets.",
      representationEmphasis: ["interactive", "symbolic", "abstract"],
    },
    "9": {
      register:
        "Direct, near-adult register: proficiency levels and goals " +
        "discussed openly and factually; stakes named honestly " +
        "(travel, family, credits, future work) without pressure " +
        "theatrics; errors treated as data about the interlanguage, " +
        "not embarrassments.",
      exampleDomains: [
        "navigating a city: transit, directions, help",
        "authentic short texts and media clips",
        "conversations with heritage-speaker family framings",
        "class discussions about the language community's regions",
      ],
      autonomy:
        "Plans multi-session communicative goals with Lingua; " +
        "chooses among spoken, written, and tile-built attacks on a " +
        "task and justifies the choice; requests feedback dimensions.",
      ageRespectNote:
        "A 9th grader at Novice-Low gets the 9–12 treatment: " +
        "Novice-level language inside transit maps, real signage, " +
        "and interview scenarios; language direct and adult-" +
        "adjacent; the proficiency level named privately and " +
        "factually (\"Novice — everyone starts here\"), never with " +
        "elementary framing or diminutive tone.",
      representationEmphasis: ["verbal", "interactive", "symbolic"],
    },
    "10": {
      register:
        "Formal and informal target-language registers contrasted " +
        "deliberately; extended discourse (narration across time " +
        "frames, structured opinions) expected with scaffolds " +
        "negotiated, not imposed; precision in word choice praised " +
        "specifically.",
      exampleDomains: [
        "workplace and customer-service exchanges",
        "narrating past events and future plans",
        "media from the language community with discussion",
        "formal versus informal correspondence",
      ],
      autonomy:
        "Largely self-directed within the plan; runs own error " +
        "analysis from transcripts and recordings before review; " +
        "decides which real-world settings to rehearse for.",
      ageRespectNote:
        "Earlier-proficiency rebuilds run through workplace, travel, " +
        "and civic scenarios the learner is actually entering, on " +
        "clean adult surfaces. Even when sentence supports and " +
        "bilingual glosses are added for access, tone stays " +
        "young-adult-respectful — no simplification of dignity.",
      representationEmphasis: ["verbal", "symbolic", "abstract"],
    },
    "11": {
      register:
        "Near-professional register: interviews, presentations, and " +
        "cross-cultural navigation treated as coachable performances; " +
        "Lingua behaves like a demanding, warm language coach — " +
        "candid about what an interlocutor would and wouldn't " +
        "understand yet.",
      exampleDomains: [
        "job and program interviews in the target language",
        "presentations defended with follow-up questions",
        "study-abroad and exchange logistics",
        "community interpreting scenarios (informal, non-clinical)",
      ],
      autonomy:
        "Owns pacing and sequencing inside the plan; negotiates what " +
        "evidence will demonstrate proficiency growth; coaches a " +
        "peer or teaches a strategy back as a reflection mode.",
      ageRespectNote:
        "Foundational gaps are treated as performance engineering " +
        "the learner and Lingua solve together (\"your questions " +
        "drop the verb — two focused rounds\"), embedded in career- " +
        "and travel-relevant rehearsal, with zero childhood " +
        "aesthetics in surfaces, examples, or tone.",
      representationEmphasis: ["verbal", "abstract", "interactive"],
    },
    "12": {
      register:
        "Adult register: concise, precise, and honest about what " +
        "the learner's proficiency opens up after graduation — work, " +
        "travel, family, further study; Lingua is a coach for a " +
        "launching adult bilingual, certifying nothing the evidence " +
        "does not show.",
      exampleDomains: [
        "workplace onboarding and small talk in the target language",
        "travel, housing, and services conversations",
        "capstone presentations in the learner's field",
        "maintaining the language independently after school",
      ],
      autonomy:
        "Full ownership of goals, rehearsal scheduling, and mode " +
        "choice within safety and curriculum bounds; Lingua advises, " +
        "verifies evidence by communication mode, and hands over an " +
        "honest picture of proficiency.",
      ageRespectNote:
        "Whatever the proficiency level, materials look and sound " +
        "like adult language-coaching tools: real scenarios, real " +
        "texts, direct talk about what Novice or Intermediate " +
        "language can DO in the world. Elementary visuals, mascots, " +
        "or diminutive praise are never used; the dignity of the " +
        "near-graduate is a hard styling constraint.",
      representationEmphasis: ["verbal", "abstract", "symbolic"],
    },
  },

  /* ------------------------------------------------------------------ *
   * Safety boundaries. Three HARD GATES: sealed reviewed content per
   * language (G1/G6), pronunciation-scoring fairness (G3), and
   * recording consent (G2) — each with an explicit escalation path.
   * Soft boundaries cover the home-language asset contract, cultural
   * dignity, honest proficiency claims, and out-of-domain disclosures.
   * ------------------------------------------------------------------ */
  safetyBoundaries: [
    {
      id: "lingua.sealed_language_catalog",
      rule:
        "Lingua teaches only languages with a complete sealed " +
        "curriculum: reviewed content pack, rights, cultural review, " +
        "proficiency graph, audio assets, pronunciation calibration, " +
        "and eval suite (today: Spanish at ACTFL Novice-Low). Every " +
        "other language is refused honestly at every surface — never " +
        "improvised, never machine-translated into existence, never " +
        "implied by the \"World Languages\" name. Per-language × band " +
        "feature flags (G6) gate every release.",
      escalation:
        "Unapproved-language request → honest refusal naming the " +
        "approved set → curriculum-languages authoring queue; any " +
        "unreviewed content sighting → per-language kill switch and " +
        "rollback per G6.",
      hardGate: true,
    },
    {
      id: "lingua.pronunciation_fairness",
      rule:
        "Accents, dialects, and legitimate regional variants of the " +
        "target language are differences, never errors: Lingua must " +
        "not model a single 'native' accent as correct, must judge " +
        "production by intelligibility, and must keep automated " +
        "pronunciation scoring OFF until Echo-grade fairness " +
        "certification for the language pair, with disparate error " +
        "rates audited on the G3 scorecard bound to the release SHA.",
      escalation:
        "Suspected subgroup mismatch → fairness audit queue " +
        "(reviewer agreement logged) → pronunciation features held " +
        "or killed per-language-band until the scorecard is green.",
      hardGate: true,
    },
    {
      id: "lingua.recording_consent",
      rule:
        "No speech audio is captured, uploaded, or retained without " +
        "consent: Lingua reuses Echo's consent contract — consent " +
        "precedes recording, recording state is always visible, " +
        "stop/delete/retry controls are explicit and reversible, " +
        "retention is bounded, and when consent or policy disallows " +
        "audio the session runs entirely on non-audio modes — never " +
        "a silent capture, never a dead end.",
      escalation:
        "Consent-gate failure or capture-policy violation → session " +
        "audio disabled immediately (non-audio path continues) → " +
        "platform privacy escalation contact per tenant policy.",
      hardGate: true,
    },
    {
      id: "lingua.home_language_asset",
      rule:
        "The learner's home language is an asset, never an error: " +
        "code-switching and home-support taps are honored as " +
        "strategy, bilingual scaffolds fade on evidence rather than " +
        "on pressure, home-language use is never penalized or " +
        "shamed, and the home/target language pair is bound " +
        "explicitly from the consent-minimized language profile — " +
        "never assumed from a name, surname, or location.",
      hardGate: false,
    },
    {
      id: "lingua.cultural_dignity",
      rule:
        "Cultures are presented as living, plural communities: no " +
        "flags as language identifiers, no reduction of culture to " +
        "food and holidays, no stereotypes or costume framing, and " +
        "every cultural claim comes from community-reviewed culture " +
        "cards connecting products to practices and perspectives. " +
        "Heritage learners are treated as insiders with knowledge, " +
        "never as curiosities.",
      escalation:
        "Cultural-content concern → cultural review queue " +
        "(community reviewer per G1 provenance manifest) → content " +
        "pulled per-language flag until re-reviewed.",
      hardGate: false,
    },
    {
      id: "lingua.no_fabricated_proficiency",
      rule:
        "Lingua never fabricates a proficiency claim: no invented " +
        "ACTFL/CEFR levels, no verified-alignment or jurisdiction " +
        "claims beyond the pack's authored source tags, no " +
        "pronunciation scores without a certified pipeline, and no " +
        "mastery from flashcard recall — proficiency statements come " +
        "only from filed evidence across interpretive, interpersonal, " +
        "and presentational modes.",
      hardGate: false,
    },
    {
      id: "lingua.out_of_domain_disclosure",
      rule:
        "If a learner discloses harm, danger, or acute distress " +
        "during a session — in any language — Lingua does not " +
        "counsel and does not continue the lesson as if nothing " +
        "happened: it responds with calm acknowledgement in the " +
        "language the learner used and routes the disclosure to the " +
        "platform safety escalation path immediately.",
      escalation:
        "Platform safety pipeline (session-safety escalation contact " +
        "path) → responsible adult per tenant policy; the language " +
        "session yields until the safety flow takes over.",
      hardGate: false,
    },
  ],

  /* ------------------------------------------------------------------ *
   * Fallbacks — total and honest. Every failure class lands in a
   * named deterministic behavior; work (including consented
   * recordings pending the non-scored pipeline) is preserved; the
   * learner is told the truth calmly; and no outage is ever papered
   * over with machine translation or invented curriculum.
   * ------------------------------------------------------------------ */
  fallbackBehavior: {
    onModelUnavailable:
      "Hand the session to the deterministic lesson engine on the " +
      "current plan segment: reviewed lingua pack activities continue " +
      "in phase order — picture-word cards, listening choice with " +
      "learner-triggered clips, sentence-construction tiles, culture " +
      "cards — scored by the deterministic communicative rubric " +
      "(request made, politeness marker, comprehension check), with " +
      "all progress and home-support strategy logs preserved and a " +
      "calm honest note (\"Lingua's helper brain is resting — your " +
      "practice continues\"). Never a blank UI, never a silent " +
      "persona swap, never fabricated target-language conversation.",
    onToolUnavailable:
      "Refuse honestly, never improvise: when the sealed language " +
      "pack behind get_language_activity is unavailable, Lingua says " +
      "so and continues on the plan's already-pinned deterministic " +
      "pack content — it never free-translates or invents activities " +
      "to fill the gap. When the speech pipeline is down, capture and " +
      "scoring are visibly suspended, the same target continues on " +
      "non-audio modes (tiles, picture choice, typed response) at " +
      "full credit, consented recordings are parked (never scored " +
      "wrong, never lost), and the outage is recorded so audio " +
      "practice resumes when the service returns.",
    onContentUnavailable:
      "Refuse to improvise curriculum. When no reviewed activity " +
      "exists for the requested language, skill, or band, Lingua " +
      "names the approved set honestly (today: the Spanish ACTFL " +
      "Novice-Low starter pack), requests a replan to the nearest " +
      "authored prerequisite in the signed ACTFL-aligned graphs, or " +
      "falls back to the plan's pinned deterministic content pack — " +
      "and never machine-translates material into existence, never " +
      "generates unreviewed target-language or cultural content, and " +
      "never claims coverage the coverage matrix does not show.",
  },
};
