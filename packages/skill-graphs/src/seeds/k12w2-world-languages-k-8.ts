import type { SkillGraph } from "../types.js";

/**
 * K12-2 Wave 2, world languages, grades K-8.
 * Individually authored Aivo scope; proficiency labels are curriculum aims,
 * not ACTFL ratings or third-party framework mappings.
 * Provenance: ai_drafted. Reviewer: null. Human SME review is pending.
 * Communication uses learner-selected target-language words through speech,
 * text, sign, or AAC; support must not compose or translate the answer.
 * Listening, transcription, and conversations permit learner-controlled
 * preparation, replay, pauses, and response time. No speed threshold applies.
 * Source-based culture/script claims require language-specific SME checks.
 */
export const k12w2WorldLanguagesK8: SkillGraph = {
  id: "k12w2-world-languages-k-8",
  title: "World Languages: K12-2 Wave 2, grades K-8",
  version: "0.1.0",
  status: "draft",
  source: "K12-2 Wave 2 — authored against data/k12-universe/world-languages.json; ai_drafted, reviewer null",
  framework: "ACTFL",
  subject: "world_languages",
  gradeBand: "K",
  skills: [
    {
      "id": "aivo.world-languages.K.count-colors-crossover",
      "title": "Bring new words into counting and art",
      "description": "I can find the amount or color a new-language word asks for.",
      "subject": "world_languages",
      "gradeBand": "K",
      "frameworkRefs": [],
      "subDomain": "connections-comparisons-communities",
      "universeRefs": [
        "u.world-languages.aivo.connections-comparisons-communities.k.count-colors-crossover"
      ],
      "prerequisites": [
        "aivo.world-languages.K.point-named-pictures"
      ],
      "evidenceStatements": [
        "During an art or counting activity, hears a taught target-language color or number, then points, eye-gazes, or directs placement of the matching color or quantity; changes the selection when the word changes."
      ]
    },
    {
      "id": "aivo.world-languages.K.spot-language-around",
      "title": "Find the language beyond our lesson",
      "description": "I can show someone a place where our new language appears.",
      "subject": "world_languages",
      "gradeBand": "K",
      "frameworkRefs": [],
      "subDomain": "connections-comparisons-communities",
      "universeRefs": [
        "u.world-languages.aivo.connections-comparisons-communities.k.spot-language-around"
      ],
      "prerequisites": [],
      "entryPoint": true,
      "evidenceStatements": [
        "Using a teacher-verified set of labels, recordings, and signs with a familiar language model, selects a matching example and alerts a partner through pointing, a picture message, or AAC; unfamiliar writing is not identified from appearance alone."
      ]
    },
    {
      "id": "aivo.world-languages.K.join-song-dance",
      "title": "Take a part in a cultural activity",
      "description": "I can join an activity by following the part its leader shows me.",
      "subject": "world_languages",
      "gradeBand": "K",
      "frameworkRefs": [],
      "subDomain": "culture",
      "universeRefs": [
        "u.world-languages.aivo.culture.k.join-song-dance"
      ],
      "prerequisites": [
        "aivo.world-languages.K.perform-song-gestures",
        "aivo.world-languages.K.match-culture-pictures"
      ],
      "evidenceStatements": [
        "After a contextualized model of a named community’s song, dance, or game, performs two agreed actions in sequence through chosen movement, signs, or AAC-controlled animation and matches the activity to its source picture."
      ]
    },
    {
      "id": "aivo.world-languages.K.match-culture-pictures",
      "title": "Connect everyday objects across settings",
      "description": "I can find something familiar beside something people use in another place.",
      "subject": "world_languages",
      "gradeBand": "K",
      "frameworkRefs": [],
      "subDomain": "culture",
      "universeRefs": [
        "u.world-languages.aivo.culture.k.match-culture-pictures"
      ],
      "prerequisites": [],
      "entryPoint": true,
      "evidenceStatements": [
        "From verified photos of food, clothing, and a celebration in one named community, pairs each with a learner-chosen home-life or fictional example serving a similar purpose through cards, eye gaze, or AAC; shared items may belong in both settings."
      ]
    },
    {
      "id": "aivo.world-languages.K.answer-by-showing",
      "title": "Let an object answer a question",
      "description": "I can show my partner which thing their question is about.",
      "subject": "world_languages",
      "gradeBand": "K",
      "frameworkRefs": [],
      "subDomain": "interpersonal-communication",
      "universeRefs": [
        "u.world-languages.aivo.interpersonal-communication.k.answer-by-showing"
      ],
      "prerequisites": [
        "aivo.world-languages.K.point-named-pictures"
      ],
      "evidenceStatements": [
        "A partner asks a practiced target-language question about one of three familiar objects; the learner selects or hands over its match, or uses eye gaze/AAC to direct the partner, then responds to a question about a different object."
      ]
    },
    {
      "id": "aivo.world-languages.K.exchange-greetings-goodbyes",
      "title": "Open and close a short interaction",
      "description": "I can let someone know when I am saying hello and when I am leaving.",
      "subject": "world_languages",
      "gradeBand": "K",
      "frameworkRefs": [],
      "subDomain": "interpersonal-communication",
      "universeRefs": [
        "u.world-languages.aivo.interpersonal-communication.k.exchange-greetings-goodbyes"
      ],
      "prerequisites": [],
      "entryPoint": true,
      "evidenceStatements": [
        "In two brief target-language exchanges, chooses a taught greeting at the start and a goodbye at the close, using words, modeled signs, a wave with a target-language AAC message, or speech; a partner responds to each."
      ]
    },
    {
      "id": "aivo.world-languages.K.follow-one-step-commands",
      "title": "Act on one classroom message",
      "description": "I can make one action match a message in our new language.",
      "subject": "world_languages",
      "gradeBand": "K",
      "frameworkRefs": [],
      "subDomain": "interpretive-listening",
      "universeRefs": [
        "u.world-languages.aivo.interpretive-listening.k.follow-one-step-commands"
      ],
      "prerequisites": [
        "aivo.world-languages.K.point-named-pictures"
      ],
      "evidenceStatements": [
        "Hears a familiar one-step target-language direction with a supporting gesture and chooses the requested action, directs an on-screen character, or selects an action/AAC card; standing or other specific body movements are not required."
      ]
    },
    {
      "id": "aivo.world-languages.K.point-named-pictures",
      "title": "Connect a heard word to its picture",
      "description": "I can find the picture that goes with a word I hear.",
      "subject": "world_languages",
      "gradeBand": "K",
      "frameworkRefs": [],
      "subDomain": "interpretive-listening",
      "universeRefs": [
        "u.world-languages.aivo.interpretive-listening.k.point-named-pictures"
      ],
      "prerequisites": [],
      "entryPoint": true,
      "evidenceStatements": [
        "After learning a small set of target-language color, animal, and body-part words, identifies their pictures through pointing, eye gaze, or AAC from contrasting choices with replay available and no response deadline."
      ]
    },
    {
      "id": "aivo.world-languages.K.perform-song-gestures",
      "title": "Give a rhyme an expressive part",
      "description": "I can help our group share a rhyme with sounds, signs, or movements.",
      "subject": "world_languages",
      "gradeBand": "K",
      "frameworkRefs": [],
      "subDomain": "presentational-speaking",
      "universeRefs": [
        "u.world-languages.aivo.presentational-speaking.k.perform-song-gestures"
      ],
      "prerequisites": [],
      "entryPoint": true,
      "evidenceStatements": [
        "During a modeled target-language rhyme, contributes an assigned recurring phrase through voice, target-language AAC playback, or corresponding signs/gestures at its phrase cue; the group pauses or rehearses at the learner’s pace."
      ]
    },
    {
      "id": "aivo.world-languages.K.show-name-favorite",
      "title": "Share a chosen favorite",
      "description": "I can let an audience know which animal or color I like.",
      "subject": "world_languages",
      "gradeBand": "K",
      "frameworkRefs": [],
      "subDomain": "presentational-speaking",
      "universeRefs": [
        "u.world-languages.aivo.presentational-speaking.k.show-name-favorite"
      ],
      "prerequisites": [
        "aivo.world-languages.K.point-named-pictures"
      ],
      "evidenceStatements": [
        "Chooses an animal or color picture and presents its taught target-language label through voice, sign, or learner-selected AAC while indicating the same picture; personal preference may be replaced by a chosen character’s preference."
      ]
    },
    {
      "id": "aivo.world-languages.1.number-words-math",
      "title": "Make a number word fit a set",
      "description": "I can give a small group of objects its new-language number name.",
      "subject": "world_languages",
      "gradeBand": "1",
      "frameworkRefs": [],
      "subDomain": "connections-comparisons-communities",
      "universeRefs": [
        "u.world-languages.aivo.connections-comparisons-communities.1.number-words-math"
      ],
      "prerequisites": [
        "aivo.world-languages.K.count-colors-crossover"
      ],
      "evidenceStatements": [
        "Counts a small counter set and a combination of two sets, then supplies the correct taught target-language total by speech, number-word tiles, or AAC; the learner controls which counters are included."
      ]
    },
    {
      "id": "aivo.world-languages.1.sort-cognate-pairs",
      "title": "Notice a resemblance between words",
      "description": "I can put words together when their shapes or sounds remind me of each other.",
      "subject": "world_languages",
      "gradeBand": "1",
      "frameworkRefs": [],
      "subDomain": "connections-comparisons-communities",
      "universeRefs": [
        "u.world-languages.aivo.connections-comparisons-communities.1.sort-cognate-pairs"
      ],
      "prerequisites": [
        "aivo.world-languages.K.spot-language-around"
      ],
      "evidenceStatements": [
        "With pictures and verified target/home-language word pairs, sorts similar-looking or similar-sounding pairs separately from contrasting pairs by cards or AAC; distinguishes resemblance from proof that two words share a meaning."
      ]
    },
    {
      "id": "aivo.world-languages.1.act-greeting-custom",
      "title": "Practice a greeting with choice",
      "description": "I can choose a respectful way to begin a meeting in a setting we have learned about.",
      "subject": "world_languages",
      "gradeBand": "1",
      "frameworkRefs": [],
      "subDomain": "culture",
      "universeRefs": [
        "u.world-languages.aivo.culture.1.act-greeting-custom"
      ],
      "prerequisites": [
        "aivo.world-languages.K.exchange-greetings-goodbyes",
        "aivo.world-languages.K.match-culture-pictures"
      ],
      "evidenceStatements": [
        "After a source identifies a greeting used in a named setting, takes both roles in a short greeting exchange using a no-contact gesture, avatar, or AAC with target-language words; touch and eye contact remain optional."
      ]
    },
    {
      "id": "aivo.world-languages.1.sort-culture-products",
      "title": "Locate products in documented everyday life",
      "description": "I can show where an everyday object appears without saying only one group uses it.",
      "subject": "world_languages",
      "gradeBand": "1",
      "frameworkRefs": [],
      "subDomain": "culture",
      "universeRefs": [
        "u.world-languages.aivo.culture.1.sort-culture-products"
      ],
      "prerequisites": [
        "aivo.world-languages.K.match-culture-pictures"
      ],
      "evidenceStatements": [
        "Sorts verified photos of foods, toys, or money into a named community, the learner’s chosen comparison setting, both, or not-yet-known, using source clues and picture/AAC explanations rather than appearance-based guessing."
      ]
    },
    {
      "id": "aivo.world-languages.1.ask-answer-names",
      "title": "Trade chosen names",
      "description": "I can find out what my partner wants to be called and share my chosen name.",
      "subject": "world_languages",
      "gradeBand": "1",
      "frameworkRefs": [],
      "subDomain": "interpersonal-communication",
      "universeRefs": [
        "u.world-languages.aivo.interpersonal-communication.1.ask-answer-names"
      ],
      "prerequisites": [
        "aivo.world-languages.K.exchange-greetings-goodbyes"
      ],
      "evidenceStatements": [
        "Initiates a taught target-language name question and answers the partner’s return question through speech or AAC-selected phrases; the partner records the chosen name correctly and no legal name is required."
      ]
    },
    {
      "id": "aivo.world-languages.1.respond-yes-no",
      "title": "Make a preference clear",
      "description": "I can let my partner know whether something is a choice I like.",
      "subject": "world_languages",
      "gradeBand": "1",
      "frameworkRefs": [],
      "subDomain": "interpersonal-communication",
      "universeRefs": [
        "u.world-languages.aivo.interpersonal-communication.1.respond-yes-no"
      ],
      "prerequisites": [
        "aivo.world-languages.K.answer-by-showing"
      ],
      "evidenceStatements": [
        "For familiar pictures, answers a partner’s target-language preference questions with the corresponding taught affirmative or negative word, signed response, or AAC/symbol card, varying the response according to a chosen preference profile."
      ]
    },
    {
      "id": "aivo.world-languages.1.act-out-story-words",
      "title": "Catch actions inside a familiar story",
      "description": "I can make a character do the action I hear in a story.",
      "subject": "world_languages",
      "gradeBand": "1",
      "frameworkRefs": [],
      "subDomain": "interpretive-listening",
      "universeRefs": [
        "u.world-languages.aivo.interpretive-listening.1.act-out-story-words"
      ],
      "prerequisites": [
        "aivo.world-languages.K.follow-one-step-commands"
      ],
      "evidenceStatements": [
        "During a familiar target-language story or song, recognizes three taught action words and performs an accessible movement, moves a toy, or selects the matching AAC action as each occurs; replay and pauses are available."
      ]
    },
    {
      "id": "aivo.world-languages.1.match-spoken-words",
      "title": "Separate color and quantity in a message",
      "description": "I can choose the right picture or amount when I hear its name.",
      "subject": "world_languages",
      "gradeBand": "1",
      "frameworkRefs": [],
      "subDomain": "interpretive-listening",
      "universeRefs": [
        "u.world-languages.aivo.interpretive-listening.1.match-spoken-words"
      ],
      "prerequisites": [
        "aivo.world-languages.K.point-named-pictures",
        "aivo.world-languages.K.count-colors-crossover"
      ],
      "evidenceStatements": [
        "Hears target-language number and color prompts in mixed order, then places or directs counters onto the matching quantities or colored pictures through physical placement, eye gaze, or AAC."
      ]
    },
    {
      "id": "aivo.world-languages.1.match-written-words",
      "title": "Find the meaning of a printed word",
      "description": "I can connect a familiar new-language word on a card with what it names.",
      "subject": "world_languages",
      "gradeBand": "1",
      "frameworkRefs": [],
      "subDomain": "interpretive-reading",
      "universeRefs": [
        "u.world-languages.aivo.interpretive-reading.1.match-written-words"
      ],
      "prerequisites": [
        "aivo.world-languages.1.recognize-name-labels"
      ],
      "evidenceStatements": [
        "Matches taught printed color, number, and animal words to pictures from contrasting choices through cards or AAC; pictures are separated from the word cards so the written form supplies the match."
      ]
    },
    {
      "id": "aivo.world-languages.1.recognize-name-labels",
      "title": "Find a name and a classroom label",
      "description": "I can pick out writing I know among other labels.",
      "subject": "world_languages",
      "gradeBand": "1",
      "frameworkRefs": [],
      "subDomain": "interpretive-reading",
      "universeRefs": [
        "u.world-languages.aivo.interpretive-reading.1.recognize-name-labels"
      ],
      "prerequisites": [
        "aivo.world-languages.K.spot-language-around"
      ],
      "evidenceStatements": [
        "Selects the learner’s chosen written name and three taught target-language classroom labels from similar-length alternatives, using pointing, eye gaze, or AAC; any transliteration of the name is verified in advance."
      ]
    },
    {
      "id": "aivo.world-languages.1.name-show-tell",
      "title": "Give each object its word",
      "description": "I can help a group recognize my objects with the words I have learned.",
      "subject": "world_languages",
      "gradeBand": "1",
      "frameworkRefs": [],
      "subDomain": "presentational-speaking",
      "universeRefs": [
        "u.world-languages.aivo.presentational-speaking.1.name-show-tell"
      ],
      "prerequisites": [
        "aivo.world-languages.K.show-name-favorite"
      ],
      "evidenceStatements": [
        "Presents three familiar objects and independently selects each target-language label through speech, word cards, signs, or AAC, pairing each message with the correct object for the audience."
      ]
    },
    {
      "id": "aivo.world-languages.1.recite-memorized-lines",
      "title": "Share a short remembered sequence",
      "description": "I can bring back a little language sequence for other people.",
      "subject": "world_languages",
      "gradeBand": "1",
      "frameworkRefs": [],
      "subDomain": "presentational-speaking",
      "universeRefs": [
        "u.world-languages.aivo.presentational-speaking.1.recite-memorized-lines"
      ],
      "prerequisites": [
        "aivo.world-languages.K.perform-song-gestures",
        "aivo.world-languages.K.exchange-greetings-goodbyes"
      ],
      "evidenceStatements": [
        "After practice, presents a short greeting, counting, or rhyme sequence in its learned order using voice, signs, or learner-selected target-language AAC segments; cues may mark the start but do not supply every next segment."
      ]
    },
    {
      "id": "aivo.world-languages.1.greeting-card-name",
      "title": "Make a tiny written greeting",
      "description": "I can put my chosen name and a familiar greeting on a card.",
      "subject": "world_languages",
      "gradeBand": "1",
      "frameworkRefs": [],
      "subDomain": "presentational-writing",
      "universeRefs": [
        "u.world-languages.aivo.presentational-writing.1.greeting-card-name"
      ],
      "prerequisites": [
        "aivo.world-languages.1.recognize-name-labels"
      ],
      "evidenceStatements": [
        "Completes a card frame with a chosen name and a taught target-language word using handwriting, keyboard, letter tiles, or AAC-directed scribing, locating each in the intended name/greeting space."
      ]
    },
    {
      "id": "aivo.world-languages.1.label-picture-words",
      "title": "Give a picture a readable label",
      "description": "I can leave a new-language word beside the picture it belongs to.",
      "subject": "world_languages",
      "gradeBand": "1",
      "frameworkRefs": [],
      "subDomain": "presentational-writing",
      "universeRefs": [
        "u.world-languages.aivo.presentational-writing.1.label-picture-words"
      ],
      "prerequisites": [
        "aivo.world-languages.1.match-written-words"
      ],
      "evidenceStatements": [
        "Copies supplied target-language words onto matching color, animal, and chosen family/fictional-character pictures using pen, keyboard, symbol tiles, or AAC-directed placement; checks the character sequence against each model."
      ]
    },
    {
      "id": "aivo.world-languages.1.match-symbols-sounds",
      "title": "Discover what a script symbol carries",
      "description": "I can connect a new written shape with a sound or meaning we have practiced.",
      "subject": "world_languages",
      "gradeBand": "1",
      "frameworkRefs": [],
      "subDomain": "scripts-writing-systems",
      "universeRefs": [
        "u.world-languages.aivo.scripts-writing-systems.1.match-symbols-sounds"
      ],
      "prerequisites": [
        "aivo.world-languages.1.recognize-name-labels"
      ],
      "evidenceStatements": [
        "For a small verified set of target-script symbols, matches each to its taught sound recording or meaning picture through cards, eye gaze, or AAC; the task specifies whether the symbol represents a sound unit, a word element, or a meaning."
      ]
    },
    {
      "id": "aivo.world-languages.1.trace-letters-strokes",
      "title": "Build a symbol in the taught sequence",
      "description": "I can make a written shape by putting its parts in order.",
      "subject": "world_languages",
      "gradeBand": "1",
      "frameworkRefs": [],
      "subDomain": "scripts-writing-systems",
      "universeRefs": [
        "u.world-languages.aivo.scripts-writing-systems.1.trace-letters-strokes"
      ],
      "prerequisites": [
        "aivo.world-languages.1.match-symbols-sounds"
      ],
      "evidenceStatements": [
        "Following a verified model for three basic target-script symbols, traces/copies them or orders numbered stroke paths through eye gaze/AAC and directs their drawing; the resulting form and taught stroke sequence match the model without a motor-speed criterion."
      ]
    },
    {
      "id": "aivo.world-languages.2.find-new-sounds",
      "title": "Notice a feature that is new to me",
      "description": "I can show a sound or written shape our two languages do not share in the same way.",
      "subject": "world_languages",
      "gradeBand": "2",
      "frameworkRefs": [],
      "subDomain": "connections-comparisons-communities",
      "universeRefs": [
        "u.world-languages.aivo.connections-comparisons-communities.2.find-new-sounds"
      ],
      "prerequisites": [
        "aivo.world-languages.1.sort-cognate-pairs",
        "aivo.world-languages.1.match-symbols-sounds"
      ],
      "evidenceStatements": [
        "Uses a verified contrast chart for the learner’s languages and varieties to choose a target sound or symbol absent from the comparison inventory, then locates it in two examples through pointing, playback selection, or AAC; no sound imitation is required."
      ]
    },
    {
      "id": "aivo.world-languages.2.teach-culture-game",
      "title": "Help a partner learn one game move",
      "description": "I can show someone a move that lets us take part in a game from another community.",
      "subject": "world_languages",
      "gradeBand": "2",
      "frameworkRefs": [],
      "subDomain": "connections-comparisons-communities",
      "universeRefs": [
        "u.world-languages.aivo.connections-comparisons-communities.2.teach-culture-game"
      ],
      "prerequisites": [
        "aivo.world-languages.K.join-song-dance",
        "aivo.world-languages.1.act-out-story-words"
      ],
      "evidenceStatements": [
        "After learning a sourced playground game, demonstrates or AAC-directs one move/rule for a partner, uses its taught target-language cue, and checks whether the partner can act on it; movement may use an avatar or tabletop piece."
      ]
    },
    {
      "id": "aivo.world-languages.2.holiday-symbols-identify",
      "title": "Connect a celebration clue to a practice",
      "description": "I can tell which celebration a clue belongs to and show something people do there.",
      "subject": "world_languages",
      "gradeBand": "2",
      "frameworkRefs": [],
      "subDomain": "culture",
      "universeRefs": [
        "u.world-languages.aivo.culture.2.holiday-symbols-identify"
      ],
      "prerequisites": [
        "aivo.world-languages.1.sort-culture-products"
      ],
      "evidenceStatements": [
        "With a verified example from a named community, matches a symbol to its celebration and supplies one documented activity through picture sequencing, a short target-language phrase, or AAC; shared symbols need the supplied context."
      ]
    },
    {
      "id": "aivo.world-languages.2.practice-polite-customs",
      "title": "Choose a courteous action for this setting",
      "description": "I can help a greeting or meal go smoothly using a custom we have learned.",
      "subject": "world_languages",
      "gradeBand": "2",
      "frameworkRefs": [],
      "subDomain": "culture",
      "universeRefs": [
        "u.world-languages.aivo.culture.2.practice-polite-customs"
      ],
      "prerequisites": [
        "aivo.world-languages.1.act-greeting-custom"
      ],
      "evidenceStatements": [
        "In a contextualized greeting or pretend-meal scene, selects and enacts two taught courteous responses through gesture, target-language AAC, or speech, with a no-touch/no-eating option; explains the selected situation by matching its picture."
      ]
    },
    {
      "id": "aivo.world-languages.2.exchange-age-feelings",
      "title": "Trade a little everyday information",
      "description": "I can learn something about my partner and give them a useful answer about me.",
      "subject": "world_languages",
      "gradeBand": "2",
      "frameworkRefs": [],
      "subDomain": "interpersonal-communication",
      "universeRefs": [
        "u.world-languages.aivo.interpersonal-communication.2.exchange-age-feelings"
      ],
      "prerequisites": [
        "aivo.world-languages.1.ask-answer-names",
        "aivo.world-languages.1.respond-yes-no"
      ],
      "evidenceStatements": [
        "Uses practiced target-language questions and answers about age, a chosen feeling, and weather in reciprocal partner turns through voice, signs, or AAC; fictional identities and feeling cards protect private information."
      ]
    },
    {
      "id": "aivo.world-languages.2.request-object-politely",
      "title": "Ask for an object and acknowledge help",
      "description": "I can get a classroom task started by asking for what I need.",
      "subject": "world_languages",
      "gradeBand": "2",
      "frameworkRefs": [],
      "subDomain": "interpersonal-communication",
      "universeRefs": [
        "u.world-languages.aivo.interpersonal-communication.2.request-object-politely"
      ],
      "prerequisites": [
        "aivo.world-languages.1.ask-answer-names",
        "aivo.world-languages.K.answer-by-showing"
      ],
      "evidenceStatements": [
        "During a shared task, selects a taught target-language request naming the needed object, directs it to a partner, and sends the appropriate thanks when the object is offered through speech, sign, or AAC."
      ]
    },
    {
      "id": "aivo.world-languages.2.choose-matching-picture",
      "title": "Understand a whole short message",
      "description": "I can pick the scene that fits what a little sentence tells me.",
      "subject": "world_languages",
      "gradeBand": "2",
      "frameworkRefs": [],
      "subDomain": "interpretive-listening",
      "universeRefs": [
        "u.world-languages.aivo.interpretive-listening.2.choose-matching-picture"
      ],
      "prerequisites": [
        "aivo.world-languages.1.match-spoken-words",
        "aivo.world-languages.1.act-out-story-words"
      ],
      "evidenceStatements": [
        "After a short target-language sentence about weather or a fictional person’s feeling, chooses its matching scene from alternatives that differ in one key detail through pointing, eye gaze, or AAC; replay is available."
      ]
    },
    {
      "id": "aivo.world-languages.2.follow-two-step-directions",
      "title": "Keep two instructions in order",
      "description": "I can move things in the order a message asks me to.",
      "subject": "world_languages",
      "gradeBand": "2",
      "frameworkRefs": [],
      "subDomain": "interpretive-listening",
      "universeRefs": [
        "u.world-languages.aivo.interpretive-listening.2.follow-two-step-directions"
      ],
      "prerequisites": [
        "aivo.world-languages.K.follow-one-step-commands",
        "aivo.world-languages.1.act-out-story-words"
      ],
      "evidenceStatements": [
        "Hears a two-action target-language direction with taught spatial words, then moves objects or directs a partner/avatar through AAC so both actions and locations are correct; may replay before starting without receiving a translated answer."
      ]
    },
    {
      "id": "aivo.world-languages.2.match-sentences-pictures",
      "title": "Check a picture against a sentence",
      "description": "I can show which picture fits all the parts of a written message.",
      "subject": "world_languages",
      "gradeBand": "2",
      "frameworkRefs": [],
      "subDomain": "interpretive-reading",
      "universeRefs": [
        "u.world-languages.aivo.interpretive-reading.2.match-sentences-pictures"
      ],
      "prerequisites": [
        "aivo.world-languages.1.match-written-words"
      ],
      "evidenceStatements": [
        "Reads a familiar-topic target-language sentence and chooses among pictures differing in actor, action, or quantity through pointing/AAC; marks the word group that rules out one tempting mismatch."
      ]
    },
    {
      "id": "aivo.world-languages.2.read-labels-captions",
      "title": "Let a short caption guide an action",
      "description": "I can use a few written words to find or arrange the right thing.",
      "subject": "world_languages",
      "gradeBand": "2",
      "frameworkRefs": [],
      "subDomain": "interpretive-reading",
      "universeRefs": [
        "u.world-languages.aivo.interpretive-reading.2.read-labels-captions"
      ],
      "prerequisites": [
        "aivo.world-languages.1.match-written-words",
        "aivo.world-languages.2.match-sentences-pictures"
      ],
      "evidenceStatements": [
        "With picture-supported target-language labels and one-line captions, locates a named object and follows a caption’s placement instruction through moving, eye-gaze choice, or AAC-directed arrangement, citing the matching written clue."
      ]
    },
    {
      "id": "aivo.world-languages.2.calendar-weather-report",
      "title": "Give our group a daily update",
      "description": "I can help the class know today’s date, weather, and a feeling I choose to share.",
      "subject": "world_languages",
      "gradeBand": "2",
      "frameworkRefs": [],
      "subDomain": "presentational-speaking",
      "universeRefs": [
        "u.world-languages.aivo.presentational-speaking.2.calendar-weather-report"
      ],
      "prerequisites": [
        "aivo.world-languages.2.exchange-age-feelings",
        "aivo.world-languages.1.recite-memorized-lines"
      ],
      "evidenceStatements": [
        "Builds a calendar-time update from practiced target-language phrases for the supplied date, observed or pictured weather, and a chosen/fictional feeling, then presents the three parts through voice, signs, or learner-selected AAC."
      ]
    },
    {
      "id": "aivo.world-languages.2.present-family-drawing",
      "title": "Introduce the people or pets in a drawing",
      "description": "I can give each figure in my drawing a little introduction.",
      "subject": "world_languages",
      "gradeBand": "2",
      "frameworkRefs": [],
      "subDomain": "presentational-speaking",
      "universeRefs": [
        "u.world-languages.aivo.presentational-speaking.2.present-family-drawing"
      ],
      "prerequisites": [
        "aivo.world-languages.1.name-show-tell",
        "aivo.world-languages.2.exchange-age-feelings"
      ],
      "evidenceStatements": [
        "Presents a learner-created real or fictional family/pet picture, supplies one taught target-language phrase for each of three figures through voice, sign, or AAC, and clearly indicates which figure each phrase describes."
      ]
    },
    {
      "id": "aivo.world-languages.2.all-about-me-frame",
      "title": "Fill a small personal profile",
      "description": "I can put a few chosen facts where a reader expects to find them.",
      "subject": "world_languages",
      "gradeBand": "2",
      "frameworkRefs": [],
      "subDomain": "presentational-writing",
      "universeRefs": [
        "u.world-languages.aivo.presentational-writing.2.all-about-me-frame"
      ],
      "prerequisites": [
        "aivo.world-languages.1.greeting-card-name",
        "aivo.world-languages.1.label-picture-words"
      ],
      "evidenceStatements": [
        "Completes a target-language name, age, and favorite-color frame with correct familiar words/numerals using keyboard, word tiles, AAC-directed scribing, or handwriting; a fictional profile is equally acceptable."
      ]
    },
    {
      "id": "aivo.world-languages.2.caption-own-drawings",
      "title": "Recall the words for my picture",
      "description": "I can give my drawing a caption without copying a word model.",
      "subject": "world_languages",
      "gradeBand": "2",
      "frameworkRefs": [],
      "subDomain": "presentational-writing",
      "universeRefs": [
        "u.world-languages.aivo.presentational-writing.2.caption-own-drawings"
      ],
      "prerequisites": [
        "aivo.world-languages.1.label-picture-words",
        "aivo.world-languages.2.copy-words-model"
      ],
      "evidenceStatements": [
        "For an original drawing, recalls a taught target-language word or phrase and encodes it with handwriting, keyboard, or letter/character selection without a visible complete-word model; learner-directed scribing records rather than supplies the sequence."
      ]
    },
    {
      "id": "aivo.world-languages.2.copy-words-model",
      "title": "Keep a written word recognizable",
      "description": "I can make the parts of a copied word clear and leave the spaces its script needs.",
      "subject": "world_languages",
      "gradeBand": "2",
      "frameworkRefs": [],
      "subDomain": "scripts-writing-systems",
      "universeRefs": [
        "u.world-languages.aivo.scripts-writing-systems.2.copy-words-model"
      ],
      "prerequisites": [
        "aivo.world-languages.1.label-picture-words"
      ],
      "evidenceStatements": [
        "Recreates three modeled target-script words by handwriting, keyboard, or AAC-directed symbol placement, checking character order, distinctive features, and script-appropriate boundaries against the model."
      ]
    },
    {
      "id": "aivo.world-languages.2.identify-special-marks",
      "title": "Find what a small mark changes",
      "description": "I can notice when a little mark makes a written form work differently.",
      "subject": "world_languages",
      "gradeBand": "2",
      "frameworkRefs": [],
      "subDomain": "scripts-writing-systems",
      "universeRefs": [
        "u.world-languages.aivo.scripts-writing-systems.2.identify-special-marks"
      ],
      "prerequisites": [
        "aivo.world-languages.1.match-symbols-sounds"
      ],
      "evidenceStatements": [
        "Using verified contrasts from the chosen script, locates a taught accent, tone sign, or diacritic and matches marked/unmarked forms to their distinct sound or meaning through playback/picture selection or AAC; only marks present in that script are tested."
      ]
    },
    {
      "id": "aivo.world-languages.3.compare-plural-politeness",
      "title": "Notice two ways of expressing the same idea",
      "description": "I can show how our two languages signal more than one or a courteous request.",
      "subject": "world_languages",
      "gradeBand": "3",
      "frameworkRefs": [],
      "subDomain": "connections-comparisons-communities",
      "universeRefs": [
        "u.world-languages.aivo.connections-comparisons-communities.3.compare-plural-politeness"
      ],
      "prerequisites": [
        "aivo.world-languages.2.find-new-sounds",
        "aivo.world-languages.2.request-object-politely"
      ],
      "evidenceStatements": [
        "Builds paired target/home-language examples from a verified guide, marks the feature that signals plurality or a polite request, and explains one similarity or difference through annotation, text, or AAC without assuming a shared grammatical pattern."
      ]
    },
    {
      "id": "aivo.world-languages.3.picture-dictionary-facts",
      "title": "Find another subject’s answer through language",
      "description": "I can use a word or map label to learn something for another lesson.",
      "subject": "world_languages",
      "gradeBand": "3",
      "frameworkRefs": [],
      "subDomain": "connections-comparisons-communities",
      "universeRefs": [
        "u.world-languages.aivo.connections-comparisons-communities.3.picture-dictionary-facts"
      ],
      "prerequisites": [
        "aivo.world-languages.2.read-labels-captions"
      ],
      "evidenceStatements": [
        "For a task about an animal’s habitat or a named place, consults an illustrated target-language dictionary or map, records the relevant entry, and builds a word-and-picture or AAC answer whose factual claim can be checked against that entry."
      ]
    },
    {
      "id": "aivo.world-languages.3.describe-celebration-sentences",
      "title": "Explain what happens in one celebration",
      "description": "I can help a listener picture a celebration from the details I have checked.",
      "subject": "world_languages",
      "gradeBand": "3",
      "frameworkRefs": [],
      "subDomain": "culture",
      "universeRefs": [
        "u.world-languages.aivo.culture.3.describe-celebration-sentences"
      ],
      "prerequisites": [
        "aivo.world-languages.2.holiday-symbols-identify",
        "aivo.world-languages.2.present-family-drawing"
      ],
      "evidenceStatements": [
        "From a sourced account of a named community’s celebration, composes short target-language sentences connecting a food, a musical activity, and another practice to that event through text, speech, or AAC; does not imply all community members participate."
      ]
    },
    {
      "id": "aivo.world-languages.3.model-craft-recipe",
      "title": "Make and label a cultural example",
      "description": "I can build a model and give its materials the names I have learned.",
      "subject": "world_languages",
      "gradeBand": "3",
      "frameworkRefs": [],
      "subDomain": "culture",
      "universeRefs": [
        "u.world-languages.aivo.culture.3.model-craft-recipe"
      ],
      "prerequisites": [
        "aivo.world-languages.2.teach-culture-game",
        "aivo.world-languages.2.copy-words-model"
      ],
      "evidenceStatements": [
        "Follows a verified simple craft or model-recipe sequence from a named community, assembles or directs a safe nonconsumable model, and attaches target-language names to the materials through cards, speech, or AAC; identifies the example’s source."
      ]
    },
    {
      "id": "aivo.world-languages.3.family-pet-questions",
      "title": "Find out about a chosen household",
      "description": "I can keep a small exchange going about the people or animals in a picture.",
      "subject": "world_languages",
      "gradeBand": "3",
      "frameworkRefs": [],
      "subDomain": "interpersonal-communication",
      "universeRefs": [
        "u.world-languages.aivo.interpersonal-communication.3.family-pet-questions"
      ],
      "prerequisites": [
        "aivo.world-languages.2.exchange-age-feelings",
        "aivo.world-languages.2.present-family-drawing"
      ],
      "evidenceStatements": [
        "Using real or fictional household pictures, asks and answers target-language questions about two figures, follows the partner’s actual answers, and indicates the referred figure through speech, text, signs, or AAC."
      ]
    },
    {
      "id": "aivo.world-languages.3.snack-roleplay-order",
      "title": "Make a pretend order complete",
      "description": "I can let a partner know which snack I want and how many.",
      "subject": "world_languages",
      "gradeBand": "3",
      "frameworkRefs": [],
      "subDomain": "interpersonal-communication",
      "universeRefs": [
        "u.world-languages.aivo.interpersonal-communication.3.snack-roleplay-order"
      ],
      "prerequisites": [
        "aivo.world-languages.2.request-object-politely",
        "aivo.world-languages.1.number-words-math"
      ],
      "evidenceStatements": [
        "In a pretend counter exchange, requests two pictured items with quantities in the target language, responds to a partner’s confirmation, and corrects a deliberately wrong quantity through voice, text, or AAC; no eating or purchase is required."
      ]
    },
    {
      "id": "aivo.world-languages.3.sort-words-categories",
      "title": "Catch familiar words inside longer speech",
      "description": "I can pick out the things a sentence mentions and put them in useful groups.",
      "subject": "world_languages",
      "gradeBand": "3",
      "frameworkRefs": [],
      "subDomain": "interpretive-listening",
      "universeRefs": [
        "u.world-languages.aivo.interpretive-listening.3.sort-words-categories"
      ],
      "prerequisites": [
        "aivo.world-languages.2.choose-matching-picture"
      ],
      "evidenceStatements": [
        "Hears full target-language sentences containing taught food, animal, and classroom words, places their picture cards into the corresponding categories through physical or AAC-directed sorting, and excludes an unmentioned distractor."
      ]
    },
    {
      "id": "aivo.world-languages.3.story-who-what-where",
      "title": "Recover a story’s people, action, and place",
      "description": "I can show who did something and where a heard story took place.",
      "subject": "world_languages",
      "gradeBand": "3",
      "frameworkRefs": [],
      "subDomain": "interpretive-listening",
      "universeRefs": [
        "u.world-languages.aivo.interpretive-listening.3.story-who-what-where"
      ],
      "prerequisites": [
        "aivo.world-languages.2.choose-matching-picture",
        "aivo.world-languages.2.follow-two-step-directions"
      ],
      "evidenceStatements": [
        "After an illustrated target-language read-aloud, builds a three-part who/action/place board through pictures, signs, text, or AAC and matches each selection to a replayed line rather than the illustration alone."
      ]
    },
    {
      "id": "aivo.world-languages.3.cognates-text-gist",
      "title": "Test word clues against the whole text",
      "description": "I can use words I recognize to decide what a short passage is about.",
      "subject": "world_languages",
      "gradeBand": "3",
      "frameworkRefs": [],
      "subDomain": "interpretive-reading",
      "universeRefs": [
        "u.world-languages.aivo.interpretive-reading.3.cognates-text-gist"
      ],
      "prerequisites": [
        "aivo.world-languages.1.sort-cognate-pairs",
        "aivo.world-languages.2.match-sentences-pictures"
      ],
      "evidenceStatements": [
        "Marks familiar forms and verified cognates in an illustrated target-language passage, selects a matching main-topic statement, and rejects a misleading look-alike by checking its surrounding words or picture evidence."
      ]
    },
    {
      "id": "aivo.world-languages.3.schedule-menu-questions",
      "title": "Locate an answer in a practical text",
      "description": "I can find the entry that tells me who, what, or when.",
      "subject": "world_languages",
      "gradeBand": "3",
      "frameworkRefs": [],
      "subDomain": "interpretive-reading",
      "universeRefs": [
        "u.world-languages.aivo.interpretive-reading.3.schedule-menu-questions"
      ],
      "prerequisites": [
        "aivo.world-languages.2.read-labels-captions"
      ],
      "evidenceStatements": [
        "Uses a simple target-language schedule or contextualized menu to answer one who question, one what question, and one when question, locating the relevant row or heading for each through annotation, pointing, or AAC; the selected document must supply all three answers."
      ]
    },
    {
      "id": "aivo.world-languages.3.describe-picture-aloud",
      "title": "Put several picture details into sentences",
      "description": "I can help an audience recognize a picture from the details I give.",
      "subject": "world_languages",
      "gradeBand": "3",
      "frameworkRefs": [],
      "subDomain": "presentational-speaking",
      "universeRefs": [
        "u.world-languages.aivo.presentational-speaking.3.describe-picture-aloud"
      ],
      "prerequisites": [
        "aivo.world-languages.1.name-show-tell",
        "aivo.world-languages.2.present-family-drawing"
      ],
      "evidenceStatements": [
        "Composes and delivers target-language sentences identifying color, size, and quantity in a supplied picture through speech or learner-built AAC, then checks that a listener can distinguish it from a similar picture."
      ]
    },
    {
      "id": "aivo.world-languages.3.self-introduction-talk",
      "title": "Build a short introduction for listeners",
      "description": "I can give people a few connected clues about who I choose to introduce.",
      "subject": "world_languages",
      "gradeBand": "3",
      "frameworkRefs": [],
      "subDomain": "presentational-speaking",
      "universeRefs": [
        "u.world-languages.aivo.presentational-speaking.3.self-introduction-talk"
      ],
      "prerequisites": [
        "aivo.world-languages.2.exchange-age-feelings",
        "aivo.world-languages.2.calendar-weather-report"
      ],
      "evidenceStatements": [
        "Presents three to five practiced target-language sentences about a chosen real or fictional name, age, and likes through speech, sign, or AAC, ordering them for an audience and answering a simple identification check."
      ]
    },
    {
      "id": "aivo.world-languages.3.labeled-poster-menu",
      "title": "Make a useful labeled display",
      "description": "I can arrange words and numbers so someone can use my poster.",
      "subject": "world_languages",
      "gradeBand": "3",
      "frameworkRefs": [],
      "subDomain": "presentational-writing",
      "universeRefs": [
        "u.world-languages.aivo.presentational-writing.3.labeled-poster-menu"
      ],
      "prerequisites": [
        "aivo.world-languages.2.caption-own-drawings",
        "aivo.world-languages.3.snack-roleplay-order"
      ],
      "evidenceStatements": [
        "Creates a target-language pretend menu or pet-shop poster with accurate item labels, quantities or prices, and color descriptions; a partner uses the resulting display to locate two specified items without the author explaining every label."
      ]
    },
    {
      "id": "aivo.world-languages.3.simple-family-sentences",
      "title": "Write a small connected portrait",
      "description": "I can give a reader several facts about a person or household I choose.",
      "subject": "world_languages",
      "gradeBand": "3",
      "frameworkRefs": [],
      "subDomain": "presentational-writing",
      "universeRefs": [
        "u.world-languages.aivo.presentational-writing.3.simple-family-sentences"
      ],
      "prerequisites": [
        "aivo.world-languages.2.all-about-me-frame",
        "aivo.world-languages.3.family-pet-questions"
      ],
      "evidenceStatements": [
        "Composes three to five target-language sentences using taught patterns about a real or fictional self/family profile through typing, AAC, or learner-directed scribing, preserving referents and matching each sentence to the supplied facts."
      ]
    },
    {
      "id": "aivo.world-languages.3.decode-sound-symbol",
      "title": "Work out an unfamiliar written form",
      "description": "I can use a writing pattern I know to find how a new word is said.",
      "subject": "world_languages",
      "gradeBand": "3",
      "frameworkRefs": [],
      "subDomain": "scripts-writing-systems",
      "universeRefs": [
        "u.world-languages.aivo.scripts-writing-systems.3.decode-sound-symbol"
      ],
      "prerequisites": [
        "aivo.world-languages.2.identify-special-marks",
        "aivo.world-languages.1.match-symbols-sounds"
      ],
      "evidenceStatements": [
        "For unfamiliar words exemplifying taught, verified script patterns, derives a possible pronunciation and matches each to a recorded choice or produces it; marks the symbol group supporting the choice and checks known exceptions with a reference."
      ]
    },
    {
      "id": "aivo.world-languages.3.write-symbol-set",
      "title": "Recall a taught script inventory",
      "description": "I can bring back our basic set of written signs in the order we have learned.",
      "subject": "world_languages",
      "gradeBand": "3",
      "frameworkRefs": [],
      "subDomain": "scripts-writing-systems",
      "universeRefs": [
        "u.world-languages.aivo.scripts-writing-systems.3.write-symbol-set"
      ],
      "prerequisites": [
        "aivo.world-languages.2.copy-words-model"
      ],
      "evidenceStatements": [
        "Produces the course-defined basic symbol set without a complete model using handwriting, keyboard, or AAC-directed character selection, arranging it in the verified ordering convention; for a nonalphabetic system the bounded inventory is stated explicitly."
      ]
    },
    {
      "id": "aivo.world-languages.4.find-borrowed-words",
      "title": "Trace a word between languages",
      "description": "I can find a familiar word whose history connects our languages.",
      "subject": "world_languages",
      "gradeBand": "4",
      "frameworkRefs": [],
      "subDomain": "connections-comparisons-communities",
      "universeRefs": [
        "u.world-languages.aivo.connections-comparisons-communities.4.find-borrowed-words"
      ],
      "prerequisites": [
        "aivo.world-languages.1.sort-cognate-pairs",
        "aivo.world-languages.3.cognates-text-gist"
      ],
      "evidenceStatements": [
        "Uses a supplied etymology reference to verify two target-language loans in the comparison language, locates each in a daily-life text, and distinguishes documented borrowing from a coincidental resemblance through an annotated display or AAC."
      ]
    },
    {
      "id": "aivo.world-languages.4.research-simple-sources",
      "title": "Bring language evidence to a small inquiry",
      "description": "I can answer a factual question by checking a source in the language I am learning.",
      "subject": "world_languages",
      "gradeBand": "4",
      "frameworkRefs": [],
      "subDomain": "connections-comparisons-communities",
      "universeRefs": [
        "u.world-languages.aivo.connections-comparisons-communities.4.research-simple-sources"
      ],
      "prerequisites": [
        "aivo.world-languages.3.picture-dictionary-facts",
        "aivo.world-languages.3.cognates-text-gist"
      ],
      "evidenceStatements": [
        "Investigates one bounded animal, place, or weather question in two accessible target-language sources, records the answer and supporting words/labels, and marks any point on which the sources differ instead of inventing an agreement."
      ]
    },
    {
      "id": "aivo.world-languages.4.landmarks-foods-arts",
      "title": "Place cultural examples on a map",
      "description": "I can connect a place with examples of what people make, visit, or enjoy there.",
      "subject": "world_languages",
      "gradeBand": "4",
      "frameworkRefs": [],
      "subDomain": "culture",
      "universeRefs": [
        "u.world-languages.aivo.culture.4.landmarks-foods-arts"
      ],
      "prerequisites": [
        "aivo.world-languages.3.picture-dictionary-facts",
        "aivo.world-languages.1.sort-culture-products"
      ],
      "evidenceStatements": [
        "From verified source cards, locates a landmark, food example, and art example in their documented places and attaches target-language labels with one supporting source clue each; a product’s place of use is not automatically its place of origin."
      ]
    },
    {
      "id": "aivo.world-languages.4.roleplay-daily-customs",
      "title": "Make a daily scene fit its context",
      "description": "I can take a role in an everyday scene using the customs described for that setting.",
      "subject": "world_languages",
      "gradeBand": "4",
      "frameworkRefs": [],
      "subDomain": "culture",
      "universeRefs": [
        "u.world-languages.aivo.culture.4.roleplay-daily-customs"
      ],
      "prerequisites": [
        "aivo.world-languages.2.practice-polite-customs",
        "aivo.world-languages.3.snack-roleplay-order"
      ],
      "evidenceStatements": [
        "In a sourced shopping, meal, or school scene, exchanges target-language messages and chooses two context-appropriate actions, then responds to a partner’s different preference through speech, text, or AAC; no touch, eating, or personal conformity is required."
      ]
    },
    {
      "id": "aivo.world-languages.4.likes-dislikes-exchange",
      "title": "Learn how a partner’s preferences compare",
      "description": "I can share what I enjoy and find out whether my partner feels the same.",
      "subject": "world_languages",
      "gradeBand": "4",
      "frameworkRefs": [],
      "subDomain": "interpersonal-communication",
      "universeRefs": [
        "u.world-languages.aivo.interpersonal-communication.4.likes-dislikes-exchange"
      ],
      "prerequisites": [
        "aivo.world-languages.1.respond-yes-no",
        "aivo.world-languages.3.family-pet-questions"
      ],
      "evidenceStatements": [
        "Exchanges short target-language sentences about a food, game, and school subject, follows a partner’s affirmative or negative answer with a relevant response, and accurately records whether the partners' chosen preferences match or differ using text or AAC if preferred."
      ]
    },
    {
      "id": "aivo.world-languages.4.picture-talk-followups",
      "title": "Ask for a missing picture detail",
      "description": "I can use my partner’s answer to decide what to ask next.",
      "subject": "world_languages",
      "gradeBand": "4",
      "frameworkRefs": [],
      "subDomain": "interpersonal-communication",
      "universeRefs": [
        "u.world-languages.aivo.interpersonal-communication.4.picture-talk-followups"
      ],
      "prerequisites": [
        "aivo.world-languages.3.family-pet-questions",
        "aivo.world-languages.3.describe-picture-aloud"
      ],
      "evidenceStatements": [
        "During an information-gap picture exchange, asks taught who/what/where questions in the target language, chooses at least one follow-up from the partner’s answer, and completes a missing picture detail through speech, text, signs, or AAC."
      ]
    },
    {
      "id": "aivo.world-languages.4.sequence-dialogue-frames",
      "title": "Follow a conversation’s changing situation",
      "description": "I can arrange the moments of a conversation in the order I hear them.",
      "subject": "world_languages",
      "gradeBand": "4",
      "frameworkRefs": [],
      "subDomain": "interpretive-listening",
      "universeRefs": [
        "u.world-languages.aivo.interpretive-listening.4.sequence-dialogue-frames"
      ],
      "prerequisites": [
        "aivo.world-languages.3.story-who-what-where"
      ],
      "evidenceStatements": [
        "Listens to a short two-speaker target-language exchange, orders its picture frames, and attributes a key turn to the correct speaker through icons, annotation, or AAC; replay supports checking without displaying a transcript first."
      ]
    },
    {
      "id": "aivo.world-languages.4.spoken-announcement-details",
      "title": "Catch the details someone needs to act",
      "description": "I can recover the names, amounts, and times in a clear announcement.",
      "subject": "world_languages",
      "gradeBand": "4",
      "frameworkRefs": [],
      "subDomain": "interpretive-listening",
      "universeRefs": [
        "u.world-languages.aivo.interpretive-listening.4.spoken-announcement-details"
      ],
      "prerequisites": [
        "aivo.world-languages.3.sort-words-categories",
        "aivo.world-languages.3.schedule-menu-questions"
      ],
      "evidenceStatements": [
        "Hears a clear target-language announcement at a learner-agreed pace and completes a name/number/time organizer with its stated details; checks a confusable pair on replay and uses AAC or written entries without a response deadline."
      ]
    },
    {
      "id": "aivo.world-languages.4.scan-authentic-details",
      "title": "Find a detail in a real-world document",
      "description": "I can locate the small piece of information my question needs.",
      "subject": "world_languages",
      "gradeBand": "4",
      "frameworkRefs": [],
      "subDomain": "interpretive-reading",
      "universeRefs": [
        "u.world-languages.aivo.interpretive-reading.4.scan-authentic-details"
      ],
      "prerequisites": [
        "aivo.world-languages.3.schedule-menu-questions"
      ],
      "evidenceStatements": [
        "In a verified target-language flyer, menu, or ticket, locates a stated name, date, and price, marks the relevant field for each, and distinguishes the requested value from a nearby distractor using annotations or AAC."
      ]
    },
    {
      "id": "aivo.world-languages.4.sequence-story-events",
      "title": "Rebuild a story from its written clues",
      "description": "I can show how one story event leads to the next.",
      "subject": "world_languages",
      "gradeBand": "4",
      "frameworkRefs": [],
      "subDomain": "interpretive-reading",
      "universeRefs": [
        "u.world-languages.aivo.interpretive-reading.4.sequence-story-events"
      ],
      "prerequisites": [
        "aivo.world-languages.3.cognates-text-gist",
        "aivo.world-languages.2.match-sentences-pictures"
      ],
      "evidenceStatements": [
        "Reads a short illustrated target-language story, orders its main event cards, and supports two transitions with words from the text; includes one event whose placement cannot be solved from the pictures alone."
      ]
    },
    {
      "id": "aivo.world-languages.4.retell-story-parts",
      "title": "Give listeners the shape of a story",
      "description": "I can carry a listener from a story’s starting situation to its outcome.",
      "subject": "world_languages",
      "gradeBand": "4",
      "frameworkRefs": [],
      "subDomain": "presentational-speaking",
      "universeRefs": [
        "u.world-languages.aivo.presentational-speaking.4.retell-story-parts"
      ],
      "prerequisites": [
        "aivo.world-languages.3.story-who-what-where",
        "aivo.world-languages.3.describe-picture-aloud"
      ],
      "evidenceStatements": [
        "Uses picture prompts to present a familiar target-language story’s opening, central change, and ending in practiced sentences through speech or learner-composed AAC, retaining the event order and principal character."
      ]
    },
    {
      "id": "aivo.world-languages.4.school-day-presentation",
      "title": "Organize a longer familiar presentation",
      "description": "I can show an audience how the parts of my day fit together.",
      "subject": "world_languages",
      "gradeBand": "4",
      "frameworkRefs": [],
      "subDomain": "presentational-speaking",
      "universeRefs": [
        "u.world-languages.aivo.presentational-speaking.4.school-day-presentation"
      ],
      "prerequisites": [
        "aivo.world-languages.3.self-introduction-talk",
        "aivo.world-languages.3.schedule-menu-questions"
      ],
      "evidenceStatements": [
        "Presents at least five rehearsed target-language sentences about a chosen or fictional school day with linked visuals through voice, signs, or AAC; the sequence makes the activities and their order intelligible without private schedule disclosure."
      ]
    },
    {
      "id": "aivo.world-languages.4.illustrated-place-description",
      "title": "Make a place understandable in writing",
      "description": "I can help a reader picture a place through connected sentences and an illustration.",
      "subject": "world_languages",
      "gradeBand": "4",
      "frameworkRefs": [],
      "subDomain": "presentational-writing",
      "universeRefs": [
        "u.world-languages.aivo.presentational-writing.4.illustrated-place-description"
      ],
      "prerequisites": [
        "aivo.world-languages.3.simple-family-sentences",
        "aivo.world-languages.3.labeled-poster-menu"
      ],
      "evidenceStatements": [
        "Composes a short target-language description of a chosen real or fictional home/school/place using practiced sentence patterns, links at least three details to an illustration, and checks that pronouns or labels identify the intended objects."
      ]
    },
    {
      "id": "aivo.world-languages.4.write-simple-invitation",
      "title": "Leave a clear invitation or thanks",
      "description": "I can write a small message that lets a reader know why I am contacting them.",
      "subject": "world_languages",
      "gradeBand": "4",
      "frameworkRefs": [],
      "subDomain": "presentational-writing",
      "universeRefs": [
        "u.world-languages.aivo.presentational-writing.4.write-simple-invitation"
      ],
      "prerequisites": [
        "aivo.world-languages.1.greeting-card-name",
        "aivo.world-languages.3.simple-family-sentences"
      ],
      "evidenceStatements": [
        "Composes a target-language invitation or thank-you note with a taught opening and closing, a named purpose, and the details a recipient needs; a class partner identifies the requested action or acknowledged help from the text."
      ]
    },
    {
      "id": "aivo.world-languages.4.read-without-romanization",
      "title": "Read the script itself",
      "description": "I can get a familiar passage’s meaning from its own writing system.",
      "subject": "world_languages",
      "gradeBand": "4",
      "frameworkRefs": [],
      "subDomain": "scripts-writing-systems",
      "universeRefs": [
        "u.world-languages.aivo.scripts-writing-systems.4.read-without-romanization"
      ],
      "prerequisites": [
        "aivo.world-languages.3.decode-sound-symbol",
        "aivo.world-languages.2.match-sentences-pictures"
      ],
      "evidenceStatements": [
        "Reads a short familiar target-script passage without romanization/transliteration, matches its details to questions or pictures, and locates the supporting forms; works at an individual pace with no oral-reading speed threshold."
      ]
    },
    {
      "id": "aivo.world-languages.4.spell-without-model",
      "title": "Recall a word’s complete written form",
      "description": "I can bring back a practiced spelling with the marks it needs.",
      "subject": "world_languages",
      "gradeBand": "4",
      "frameworkRefs": [],
      "subDomain": "scripts-writing-systems",
      "universeRefs": [
        "u.world-languages.aivo.scripts-writing-systems.4.spell-without-model"
      ],
      "prerequisites": [
        "aivo.world-languages.2.caption-own-drawings",
        "aivo.world-languages.2.identify-special-marks"
      ],
      "evidenceStatements": [
        "From pictures or meanings, encodes taught target-language words without a complete-word model, including verified required marks, through writing, keyboard, or AAC-directed symbol choices; automated whole-word completion is not evidence of the learner’s spelling choice."
      ]
    },
    {
      "id": "aivo.world-languages.5.class-exchange-participation",
      "title": "Give a class exchange a real reply",
      "description": "I can make a message that responds to something another language learner shared.",
      "subject": "world_languages",
      "gradeBand": "5",
      "frameworkRefs": [],
      "subDomain": "connections-comparisons-communities",
      "universeRefs": [
        "u.world-languages.aivo.connections-comparisons-communities.5.class-exchange-participation"
      ],
      "prerequisites": [
        "aivo.world-languages.4.write-simple-invitation",
        "aivo.world-languages.4.picture-talk-followups"
      ],
      "evidenceStatements": [
        "With a consented class exchange partner, reads/views the partner’s message and sends a target-language letter or privately shared learner-controlled recording that answers a detail and asks a relevant question; text, AAC narration, or signed presentation can carry the contribution."
      ]
    },
    {
      "id": "aivo.world-languages.5.present-crosscurricular-fact",
      "title": "Show what a language source taught me",
      "description": "I can explain a fact from another subject and show where I found it in our new language.",
      "subject": "world_languages",
      "gradeBand": "5",
      "frameworkRefs": [],
      "subDomain": "connections-comparisons-communities",
      "universeRefs": [
        "u.world-languages.aivo.connections-comparisons-communities.5.present-crosscurricular-fact"
      ],
      "prerequisites": [
        "aivo.world-languages.4.research-simple-sources",
        "aivo.world-languages.4.school-day-presentation"
      ],
      "evidenceStatements": [
        "Presents a checked science or geography fact in short target-language sentences with a visual or AAC display, identifies the source’s supporting words/data, and distinguishes the original fact from an added personal inference."
      ]
    },
    {
      "id": "aivo.world-languages.5.famous-figures-match",
      "title": "Connect people with documented work",
      "description": "I can show what a person is known for using evidence about their work.",
      "subject": "world_languages",
      "gradeBand": "5",
      "frameworkRefs": [],
      "subDomain": "culture",
      "universeRefs": [
        "u.world-languages.aivo.culture.5.famous-figures-match"
      ],
      "prerequisites": [
        "aivo.world-languages.4.landmarks-foods-arts",
        "aivo.world-languages.4.scan-authentic-details"
      ],
      "evidenceStatements": [
        "Uses verified biographical cards from a named language community to match three figures with their fields or contributions, supports each match with a source detail, and presents the match through target-language labels, text, or AAC."
      ]
    },
    {
      "id": "aivo.world-languages.5.present-tradition-reason",
      "title": "Explain why a practice matters to participants",
      "description": "I can connect a tradition with a reason its participants give for keeping it.",
      "subject": "world_languages",
      "gradeBand": "5",
      "frameworkRefs": [],
      "subDomain": "culture",
      "universeRefs": [
        "u.world-languages.aivo.culture.5.present-tradition-reason"
      ],
      "prerequisites": [
        "aivo.world-languages.3.describe-celebration-sentences",
        "aivo.world-languages.4.roleplay-daily-customs"
      ],
      "evidenceStatements": [
        "From a sourced participant account, presents a target-language description of one tradition and one attributed reason for its significance through speech, text, or AAC; identifies whose view is represented and does not turn it into every member’s belief."
      ]
    },
    {
      "id": "aivo.world-languages.5.daily-routine-conversation",
      "title": "Build a four-turn everyday exchange",
      "description": "I can keep asking and responding so a partner learns about a routine.",
      "subject": "world_languages",
      "gradeBand": "5",
      "frameworkRefs": [],
      "subDomain": "interpersonal-communication",
      "universeRefs": [
        "u.world-languages.aivo.interpersonal-communication.5.daily-routine-conversation"
      ],
      "prerequisites": [
        "aivo.world-languages.4.picture-talk-followups",
        "aivo.world-languages.4.school-day-presentation"
      ],
      "evidenceStatements": [
        "Carries a real or fictional routine exchange through at least four alternating target-language turns; each reply answers the preceding question and draws on taught sentence patterns or question prompts. Speech, text, sign, and AAC allow unhurried participation."
      ]
    },
    {
      "id": "aivo.world-languages.5.make-respond-invitations",
      "title": "Work out whether a meeting fits",
      "description": "I can offer a plan and make my acceptance or refusal understandable.",
      "subject": "world_languages",
      "gradeBand": "5",
      "frameworkRefs": [],
      "subDomain": "interpersonal-communication",
      "universeRefs": [
        "u.world-languages.aivo.interpersonal-communication.5.make-respond-invitations"
      ],
      "prerequisites": [
        "aivo.world-languages.4.likes-dislikes-exchange",
        "aivo.world-languages.4.write-simple-invitation"
      ],
      "evidenceStatements": [
        "Initiates a target-language invitation with an activity and meeting detail, then takes the responding role to accept or decline with a brief reason through speech, text, or AAC; verifies what the two partners have actually agreed."
      ]
    },
    {
      "id": "aivo.world-languages.5.audio-main-idea",
      "title": "Hear what a short clip is mainly doing",
      "description": "I can tell whether a clip is inviting, describing, or trying to persuade me.",
      "subject": "world_languages",
      "gradeBand": "5",
      "frameworkRefs": [],
      "subDomain": "interpretive-listening",
      "universeRefs": [
        "u.world-languages.aivo.interpretive-listening.5.audio-main-idea"
      ],
      "prerequisites": [
        "aivo.world-languages.4.spoken-announcement-details",
        "aivo.world-languages.3.story-who-what-where"
      ],
      "evidenceStatements": [
        "After a sourced short target-language advertisement or song refrain, states the main message, identifies its purpose where the clip makes that clear, and supports the message with a familiar phrase and a relevant delivery cue through annotations or AAC; an uncertain interpretation remains tentative."
      ]
    },
    {
      "id": "aivo.world-languages.5.draw-spoken-description",
      "title": "Build the scene a speaker describes",
      "description": "I can make a picture fit the details in a spoken message.",
      "subject": "world_languages",
      "gradeBand": "5",
      "frameworkRefs": [],
      "subDomain": "interpretive-listening",
      "universeRefs": [
        "u.world-languages.aivo.interpretive-listening.5.draw-spoken-description"
      ],
      "prerequisites": [
        "aivo.world-languages.3.describe-picture-aloud",
        "aivo.world-languages.4.spoken-announcement-details"
      ],
      "evidenceStatements": [
        "Hears a target-language description containing appearance and location details, draws or selects/assembles the matching scene through accessible controls, and checks the scene against the recording and confirms or corrects its details."
      ]
    },
    {
      "id": "aivo.world-languages.5.guess-words-context",
      "title": "Check a new word against its surroundings",
      "description": "I can test a possible word meaning using nearby clues.",
      "subject": "world_languages",
      "gradeBand": "5",
      "frameworkRefs": [],
      "subDomain": "interpretive-reading",
      "universeRefs": [
        "u.world-languages.aivo.interpretive-reading.5.guess-words-context"
      ],
      "prerequisites": [
        "aivo.world-languages.3.cognates-text-gist",
        "aivo.world-languages.4.sequence-story-events"
      ],
      "evidenceStatements": [
        "In a leveled target-language passage, proposes meanings for two unfamiliar words from sentence/picture clues and a verified cognate where applicable, then checks each proposed meaning against a reference or later sentence and confirms or revises it."
      ]
    },
    {
      "id": "aivo.world-languages.5.short-text-main-idea",
      "title": "Recover a practical text’s main message",
      "description": "I can tell a reader what an authentic little text is trying to communicate.",
      "subject": "world_languages",
      "gradeBand": "5",
      "frameworkRefs": [],
      "subDomain": "interpretive-reading",
      "universeRefs": [
        "u.world-languages.aivo.interpretive-reading.5.short-text-main-idea"
      ],
      "prerequisites": [
        "aivo.world-languages.4.scan-authentic-details",
        "aivo.world-languages.3.cognates-text-gist"
      ],
      "evidenceStatements": [
        "Reads a sourced target-language advertisement, invitation, or sign, gives its central message through a brief statement or AAC selection, and points to two textual clues rather than merely naming the pictured object."
      ]
    },
    {
      "id": "aivo.world-languages.5.present-simple-howto",
      "title": "Guide someone through a small process",
      "description": "I can make a short set of instructions easy to follow from start to finish.",
      "subject": "world_languages",
      "gradeBand": "5",
      "frameworkRefs": [],
      "subDomain": "presentational-speaking",
      "universeRefs": [
        "u.world-languages.aivo.presentational-speaking.5.present-simple-howto"
      ],
      "prerequisites": [
        "aivo.world-languages.2.teach-culture-game",
        "aivo.world-languages.4.retell-story-parts"
      ],
      "evidenceStatements": [
        "Delivers a target-language how-to for a simple game or craft using taught beginning/next/final connectors, supplies the necessary actions in order through voice or AAC, and checks whether a partner can enact the sequence."
      ]
    },
    {
      "id": "aivo.world-languages.5.rehearsed-home-talk",
      "title": "Make a prepared message intelligible",
      "description": "I can prepare a familiar-topic message so my audience can recognize the words I intend.",
      "subject": "world_languages",
      "gradeBand": "5",
      "frameworkRefs": [],
      "subDomain": "presentational-speaking",
      "universeRefs": [
        "u.world-languages.aivo.presentational-speaking.5.rehearsed-home-talk"
      ],
      "prerequisites": [
        "aivo.world-languages.4.school-day-presentation",
        "aivo.world-languages.3.decode-sound-symbol"
      ],
      "evidenceStatements": [
        "Presents a rehearsed target-language account of a chosen real or fictional hobby/home topic through voice or learner-composed AAC, checks two familiar sound distinctions against verified models, and repairs an unclear word by selecting or producing the intended form."
      ]
    },
    {
      "id": "aivo.world-languages.5.comic-strip-phrases",
      "title": "Give characters messages that fit the scene",
      "description": "I can make a short comic understandable through what its characters say.",
      "subject": "world_languages",
      "gradeBand": "5",
      "frameworkRefs": [],
      "subDomain": "presentational-writing",
      "universeRefs": [
        "u.world-languages.aivo.presentational-writing.5.comic-strip-phrases"
      ],
      "prerequisites": [
        "aivo.world-languages.4.illustrated-place-description",
        "aivo.world-languages.4.retell-story-parts"
      ],
      "evidenceStatements": [
        "Creates a target-language comic or storyboard with at least three ordered panels, composes practiced phrases in speech bubbles through typing/AAC/scribing, and makes the speaker and the link between each message and picture clear."
      ]
    },
    {
      "id": "aivo.world-languages.5.postcard-daily-life",
      "title": "Write a short update with clear word order",
      "description": "I can leave a reader a small account of what my days are like.",
      "subject": "world_languages",
      "gradeBand": "5",
      "frameworkRefs": [],
      "subDomain": "presentational-writing",
      "universeRefs": [
        "u.world-languages.aivo.presentational-writing.5.postcard-daily-life"
      ],
      "prerequisites": [
        "aivo.world-languages.3.simple-family-sentences",
        "aivo.world-languages.4.write-simple-invitation"
      ],
      "evidenceStatements": [
        "Composes a postcard or practice email in the target language about a real or fictional routine, orders familiar words according to the taught language pattern, and checks that the word order makes clear who does what and revises any obscuring arrangement."
      ]
    },
    {
      "id": "aivo.world-languages.5.apply-punctuation-rules",
      "title": "Make sentence boundaries fit the script",
      "description": "I can give a reader the marks and layout our writing system expects.",
      "subject": "world_languages",
      "gradeBand": "5",
      "frameworkRefs": [],
      "subDomain": "scripts-writing-systems",
      "universeRefs": [
        "u.world-languages.aivo.scripts-writing-systems.5.apply-punctuation-rules"
      ],
      "prerequisites": [
        "aivo.world-languages.4.illustrated-place-description"
      ],
      "evidenceStatements": [
        "Revises learner-composed target-script sentences using a verified guide to applicable punctuation, case, or layout conventions, explains two changes through annotation/AAC, and does not add capitalization to a script without letter case."
      ]
    },
    {
      "id": "aivo.world-languages.5.type-input-method",
      "title": "Control how an input system forms words",
      "description": "I can get the intended written form from the keyboard or input tool I use.",
      "subject": "world_languages",
      "gradeBand": "5",
      "frameworkRefs": [],
      "subDomain": "scripts-writing-systems",
      "universeRefs": [
        "u.world-languages.aivo.scripts-writing-systems.5.type-input-method"
      ],
      "prerequisites": [
        "aivo.world-languages.2.copy-words-model"
      ],
      "evidenceStatements": [
        "Enters familiar target-language words and a sentence using the chosen keyboard/IME, selects the intended character where candidates differ, and corrects a mistaken conversion through keyboard, switch, eye-gaze, or AAC-supported control."
      ]
    },
    {
      "id": "aivo.world-languages.6.compare-idioms-proverbs",
      "title": "Understand a saying beyond its literal words",
      "description": "I can explain why two sayings may solve a similar communication problem in different ways.",
      "subject": "world_languages",
      "gradeBand": "6",
      "frameworkRefs": [],
      "subDomain": "connections-comparisons-communities",
      "universeRefs": [
        "u.world-languages.aivo.connections-comparisons-communities.6.compare-idioms-proverbs"
      ],
      "prerequisites": [
        "aivo.world-languages.3.compare-plural-politeness",
        "aivo.world-languages.5.present-tradition-reason"
      ],
      "evidenceStatements": [
        "Using verified contextual examples, pairs a target-language idiom/proverb with a comparison-language expression, separates each literal image from its intended use, and connects an attributed cultural/historical detail to the example without treating it as a whole community’s worldview."
      ]
    },
    {
      "id": "aivo.world-languages.6.use-language-community",
      "title": "Use language for a real shared purpose",
      "description": "I can take part in a small community exchange and explain what the language helped me do.",
      "subject": "world_languages",
      "gradeBand": "6",
      "frameworkRefs": [],
      "subDomain": "connections-comparisons-communities",
      "universeRefs": [
        "u.world-languages.aivo.connections-comparisons-communities.6.use-language-community"
      ],
      "prerequisites": [
        "aivo.world-languages.5.class-exchange-participation",
        "aivo.world-languages.5.daily-routine-conversation"
      ],
      "evidenceStatements": [
        "In a supervised, consented school/community interaction such as checking an event menu with its organizer, uses target-language questions or AAC messages to obtain needed information, records the response and outcome, and reports one communication adjustment without sharing private contact details."
      ]
    },
    {
      "id": "aivo.world-languages.6.observe-daily-practices",
      "title": "Separate a daily-life observation from an assumption",
      "description": "I can describe differences in two everyday scenes without guessing what everyone does.",
      "subject": "world_languages",
      "gradeBand": "6",
      "frameworkRefs": [],
      "subDomain": "culture",
      "universeRefs": [
        "u.world-languages.aivo.culture.6.observe-daily-practices"
      ],
      "prerequisites": [
        "aivo.world-languages.4.roleplay-daily-customs",
        "aivo.world-languages.5.present-tradition-reason"
      ],
      "evidenceStatements": [
        "From sourced images/video of a named community and a chosen comparison scene, notes two observable practice differences, supports each with a visible or spoken clue, and marks what cannot be determined from the record through target-language captions or AAC."
      ]
    },
    {
      "id": "aivo.world-languages.6.product-practice-link",
      "title": "Place an object inside a lived activity",
      "description": "I can show how an everyday object is used and why that context matters.",
      "subject": "world_languages",
      "gradeBand": "6",
      "frameworkRefs": [],
      "subDomain": "culture",
      "universeRefs": [
        "u.world-languages.aivo.culture.6.product-practice-link"
      ],
      "prerequisites": [
        "aivo.world-languages.4.landmarks-foods-arts",
        "aivo.world-languages.5.present-tradition-reason"
      ],
      "evidenceStatements": [
        "Investigates a verified food, garment, or sport-related object from one community, links its features to a documented practice in a target-language explanation, and distinguishes participant testimony from an inference about its significance."
      ]
    },
    {
      "id": "aivo.world-languages.6.schedule-freetime-interview",
      "title": "Let questions build a useful profile",
      "description": "I can find out how a partner organizes school and free time by varying what I ask.",
      "subject": "world_languages",
      "gradeBand": "6",
      "frameworkRefs": [],
      "subDomain": "interpersonal-communication",
      "universeRefs": [
        "u.world-languages.aivo.interpersonal-communication.6.schedule-freetime-interview"
      ],
      "prerequisites": [
        "aivo.world-languages.5.daily-routine-conversation",
        "aivo.world-languages.4.picture-talk-followups"
      ],
      "evidenceStatements": [
        "Conducts a target-language class interview with at least five distinct questions about schedule and free-time choices, uses a partner’s answer in a follow-up or clarification, and records an accurate summary through text/AAC; a fictional schedule may be used."
      ]
    },
    {
      "id": "aivo.world-languages.6.shopping-roleplay",
      "title": "Complete a small shopping exchange",
      "description": "I can work through what I want, what it costs, and how to close the exchange.",
      "subject": "world_languages",
      "gradeBand": "6",
      "frameworkRefs": [],
      "subDomain": "interpersonal-communication",
      "universeRefs": [
        "u.world-languages.aivo.interpersonal-communication.6.shopping-roleplay"
      ],
      "prerequisites": [
        "aivo.world-languages.3.snack-roleplay-order",
        "aivo.world-languages.5.make-respond-invitations"
      ],
      "evidenceStatements": [
        "In a pretend target-language shop, asks a price, states the desired item and quantity, checks the offered total using supplied numerals, and closes politely through speech, text, or AAC; no real payment is made."
      ]
    },
    {
      "id": "aivo.world-languages.6.audio-main-details",
      "title": "Connect a clip’s message with supporting details",
      "description": "I can separate what a recording is mainly saying from the details that explain it.",
      "subject": "world_languages",
      "gradeBand": "6",
      "frameworkRefs": [],
      "subDomain": "interpretive-listening",
      "universeRefs": [
        "u.world-languages.aivo.interpretive-listening.6.audio-main-details"
      ],
      "prerequisites": [
        "aivo.world-languages.5.audio-main-idea",
        "aivo.world-languages.4.spoken-announcement-details"
      ],
      "evidenceStatements": [
        "After a sourced target-language announcement or voicemail, records its main message and two relevant details through text, selected notes, or AAC, and links each detail to a replayed segment without using a transcript as the initial source."
      ]
    },
    {
      "id": "aivo.world-languages.6.follow-recipe-instructions",
      "title": "Carry a spoken process through several steps",
      "description": "I can keep a longer set of spoken instructions in an order that works.",
      "subject": "world_languages",
      "gradeBand": "6",
      "frameworkRefs": [],
      "subDomain": "interpretive-listening",
      "universeRefs": [
        "u.world-languages.aivo.interpretive-listening.6.follow-recipe-instructions"
      ],
      "prerequisites": [
        "aivo.world-languages.2.follow-two-step-directions",
        "aivo.world-languages.5.draw-spoken-description"
      ],
      "evidenceStatements": [
        "Follows a target-language craft or model-recipe recording with visual supports, completes or directs each step with accessible materials, and checks the final arrangement against the stated result; pausing and replay preserve accuracy without a speed demand."
      ]
    },
    {
      "id": "aivo.world-languages.6.follow-written-recipe",
      "title": "Use a written sequence to make a result",
      "description": "I can turn a practical text into a completed set of actions.",
      "subject": "world_languages",
      "gradeBand": "6",
      "frameworkRefs": [],
      "subDomain": "interpretive-reading",
      "universeRefs": [
        "u.world-languages.aivo.interpretive-reading.6.follow-written-recipe"
      ],
      "prerequisites": [
        "aivo.world-languages.5.short-text-main-idea",
        "aivo.world-languages.4.sequence-story-events"
      ],
      "evidenceStatements": [
        "Uses a simple target-language instruction sheet to assemble a paper model or simulated recipe, demonstrates each step through materials, pictures, or AAC-directed action, and points to the wording that resolves one order/quantity decision."
      ]
    },
    {
      "id": "aivo.world-languages.6.social-post-details",
      "title": "Recover the substance of a short authentic text",
      "description": "I can state a short text’s main point and keep its details attached to that point.",
      "subject": "world_languages",
      "gradeBand": "6",
      "frameworkRefs": [],
      "subDomain": "interpretive-reading",
      "universeRefs": [
        "u.world-languages.aivo.interpretive-reading.6.social-post-details"
      ],
      "prerequisites": [
        "aivo.world-languages.5.short-text-main-idea",
        "aivo.world-languages.5.guess-words-context"
      ],
      "evidenceStatements": [
        "Reads a verified target-language post or brief article, records the main message and two supporting details with source locations, and distinguishes a central detail from a decorative or unrelated element through text/AAC."
      ]
    },
    {
      "id": "aivo.world-languages.6.daily-life-comparison-talk",
      "title": "Compare two routines with respect for variation",
      "description": "I can help an audience see a similarity and a difference between two people’s days.",
      "subject": "world_languages",
      "gradeBand": "6",
      "frameworkRefs": [],
      "subDomain": "presentational-speaking",
      "universeRefs": [
        "u.world-languages.aivo.presentational-speaking.6.daily-life-comparison-talk"
      ],
      "prerequisites": [
        "aivo.world-languages.5.rehearsed-home-talk",
        "aivo.world-languages.6.observe-daily-practices"
      ],
      "evidenceStatements": [
        "Presents connected target-language sentences comparing a chosen real/fictional routine with a documented peer account, uses a visual/AAC timeline, and attributes the other person’s routine to that individual without generalizing to a country."
      ]
    },
    {
      "id": "aivo.world-languages.6.narrate-picture-sequence",
      "title": "Turn pictures into a connected account",
      "description": "I can carry a listener through a series of moments with words that show their order.",
      "subject": "world_languages",
      "gradeBand": "6",
      "frameworkRefs": [],
      "subDomain": "presentational-speaking",
      "universeRefs": [
        "u.world-languages.aivo.presentational-speaking.6.narrate-picture-sequence"
      ],
      "prerequisites": [
        "aivo.world-languages.4.retell-story-parts",
        "aivo.world-languages.5.present-simple-howto"
      ],
      "evidenceStatements": [
        "Narrates a supplied image sequence in connected target-language sentences through speech or learner-generated AAC, uses appropriate sequence connectors, and makes each pronoun or repeated reference traceable to the pictured participant."
      ]
    },
    {
      "id": "aivo.world-languages.6.blog-post-comparison",
      "title": "Write a comparison grounded in two accounts",
      "description": "I can show a reader how two routines line up and where they differ.",
      "subject": "world_languages",
      "gradeBand": "6",
      "frameworkRefs": [],
      "subDomain": "presentational-writing",
      "universeRefs": [
        "u.world-languages.aivo.presentational-writing.6.blog-post-comparison"
      ],
      "prerequisites": [
        "aivo.world-languages.5.postcard-daily-life",
        "aivo.world-languages.6.observe-daily-practices"
      ],
      "evidenceStatements": [
        "Composes a short target-language blog-style draft comparing a chosen routine with a sourced peer account, uses a shared comparison point for each paragraph or sentence group, and cites the peer account without public posting or private disclosure."
      ]
    },
    {
      "id": "aivo.world-languages.6.connected-paragraph-transitions",
      "title": "Make several personal topics read as one paragraph",
      "description": "I can link ideas about a day so a reader sees how they belong together.",
      "subject": "world_languages",
      "gradeBand": "6",
      "frameworkRefs": [],
      "subDomain": "presentational-writing",
      "universeRefs": [
        "u.world-languages.aivo.presentational-writing.6.connected-paragraph-transitions"
      ],
      "prerequisites": [
        "aivo.world-languages.5.postcard-daily-life",
        "aivo.world-languages.5.apply-punctuation-rules"
      ],
      "evidenceStatements": [
        "Writes a target-language paragraph joining chosen self, school, and free-time details with meaningful transitions, maintains clear referents, and checks whether each connector expresses the intended relation and revises any false cause or contrast; typing/AAC may supply learner-chosen wording."
      ]
    },
    {
      "id": "aivo.world-languages.6.sustain-writing-direction",
      "title": "Keep a passage readable across lines",
      "description": "I can maintain the writing system’s layout as my text grows longer.",
      "subject": "world_languages",
      "gradeBand": "6",
      "frameworkRefs": [],
      "subDomain": "scripts-writing-systems",
      "universeRefs": [
        "u.world-languages.aivo.scripts-writing-systems.6.sustain-writing-direction"
      ],
      "prerequisites": [
        "aivo.world-languages.5.apply-punctuation-rules",
        "aivo.world-languages.5.type-input-method"
      ],
      "evidenceStatements": [
        "Produces a target-script passage of several lines with consistent character distinction, script-appropriate spacing and direction, then checks for and corrects any layout disruption using handwriting, typography controls, or AAC-directed editing; uniform penmanship is not required."
      ]
    },
    {
      "id": "aivo.world-languages.6.use-script-dictionary",
      "title": "Find an entry through the script’s own ordering",
      "description": "I can work out where a word belongs in a reference that uses our writing system.",
      "subject": "world_languages",
      "gradeBand": "6",
      "frameworkRefs": [],
      "subDomain": "scripts-writing-systems",
      "universeRefs": [
        "u.world-languages.aivo.scripts-writing-systems.6.use-script-dictionary"
      ],
      "prerequisites": [
        "aivo.world-languages.2.copy-words-model",
        "aivo.world-languages.5.guess-words-context"
      ],
      "evidenceStatements": [
        "Locates three target-script entries using the specified alphabetic, syllabic, radical/stroke, or other verified ordering system, shows the lookup path through annotation/AAC, and selects the sense that fits a supplied sentence."
      ]
    },
    {
      "id": "aivo.world-languages.7.analyze-formality-systems",
      "title": "Explain how a language choice fits its pattern",
      "description": "I can show why the same social meaning may need different grammatical choices in two languages.",
      "subject": "world_languages",
      "gradeBand": "7",
      "frameworkRefs": [],
      "subDomain": "connections-comparisons-communities",
      "universeRefs": [
        "u.world-languages.aivo.connections-comparisons-communities.7.analyze-formality-systems"
      ],
      "prerequisites": [
        "aivo.world-languages.3.compare-plural-politeness",
        "aivo.world-languages.6.compare-idioms-proverbs"
      ],
      "evidenceStatements": [
        "Uses verified paired examples to explain one difference in grammatical gender, formality, or honorific marking, applies the pattern to a new contextualized example, and avoids inferring a person’s gender or social worth from grammatical categories."
      ]
    },
    {
      "id": "aivo.world-languages.7.crossclass-target-sources",
      "title": "Extend a subject inquiry through another language",
      "description": "I can bring a source from our new language into a question from another class.",
      "subject": "world_languages",
      "gradeBand": "7",
      "frameworkRefs": [],
      "subDomain": "connections-comparisons-communities",
      "universeRefs": [
        "u.world-languages.aivo.connections-comparisons-communities.7.crossclass-target-sources"
      ],
      "prerequisites": [
        "aivo.world-languages.4.research-simple-sources",
        "aivo.world-languages.6.social-post-details"
      ],
      "evidenceStatements": [
        "Investigates a bounded history/ecology question with at least two target-language sources, records each relevant claim and its source location, and presents a supported finding and one remaining uncertainty through target-language text, speech, or AAC."
      ]
    },
    {
      "id": "aivo.world-languages.7.compare-regional-holiday",
      "title": "Look for variation inside a shared celebration",
      "description": "I can compare two communities’ versions of an occasion without making either the only correct version.",
      "subject": "world_languages",
      "gradeBand": "7",
      "frameworkRefs": [],
      "subDomain": "culture",
      "universeRefs": [
        "u.world-languages.aivo.culture.7.compare-regional-holiday"
      ],
      "prerequisites": [
        "aivo.world-languages.3.describe-celebration-sentences",
        "aivo.world-languages.6.observe-daily-practices"
      ],
      "evidenceStatements": [
        "Using documented accounts of one celebration or milestone in two language regions, builds a target-language comparison showing one shared element and two differences, attributes each detail, and notes whose participation the accounts describe."
      ]
    },
    {
      "id": "aivo.world-languages.7.explain-practice-perspective",
      "title": "Support an interpretation of a cultural practice",
      "description": "I can connect an action with a reason given by people who take part in it.",
      "subject": "world_languages",
      "gradeBand": "7",
      "frameworkRefs": [],
      "subDomain": "culture",
      "universeRefs": [
        "u.world-languages.aivo.culture.7.explain-practice-perspective"
      ],
      "prerequisites": [
        "aivo.world-languages.5.present-tradition-reason",
        "aivo.world-languages.6.product-practice-link"
      ],
      "evidenceStatements": [
        "Draws on a participant account and a contextual source to explain a documented mealtime or etiquette practice in the target language, separates an explicitly stated value from the learner’s inference, and identifies a limit to generalizing the explanation."
      ]
    },
    {
      "id": "aivo.world-languages.7.give-simple-directions",
      "title": "Help a partner reach a place",
      "description": "I can work out a route with someone by checking places and turns.",
      "subject": "world_languages",
      "gradeBand": "7",
      "frameworkRefs": [],
      "subDomain": "interpersonal-communication",
      "universeRefs": [
        "u.world-languages.aivo.interpersonal-communication.7.give-simple-directions"
      ],
      "prerequisites": [
        "aivo.world-languages.6.shopping-roleplay",
        "aivo.world-languages.2.follow-two-step-directions"
      ],
      "evidenceStatements": [
        "In a target-language map information-gap task, asks for a destination, supplies a route with taught location terms, and answers a partner’s clarification so the partner reaches the intended location; speech, text, or AAC may carry every turn."
      ]
    },
    {
      "id": "aivo.world-languages.7.weekend-plans-conversation",
      "title": "Create a reply that fits a developing plan",
      "description": "I can put familiar words together in new ways when a partner’s plans change.",
      "subject": "world_languages",
      "gradeBand": "7",
      "frameworkRefs": [],
      "subDomain": "interpersonal-communication",
      "universeRefs": [
        "u.world-languages.aivo.interpersonal-communication.7.weekend-plans-conversation"
      ],
      "prerequisites": [
        "aivo.world-languages.5.daily-routine-conversation",
        "aivo.world-languages.5.make-respond-invitations"
      ],
      "evidenceStatements": [
        "Sustains a target-language exchange about a fictional weekend, creates at least two context-fitting sentences beyond rehearsed scripts, and adjusts a question or answer when the partner changes an activity or time; pauses and AAC composition are allowed."
      ]
    },
    {
      "id": "aivo.world-languages.7.conversation-topic-purpose",
      "title": "Recognize what a conversation is trying to do",
      "description": "I can tell who is involved in a conversation and what they are working out.",
      "subject": "world_languages",
      "gradeBand": "7",
      "frameworkRefs": [],
      "subDomain": "interpretive-listening",
      "universeRefs": [
        "u.world-languages.aivo.interpretive-listening.7.conversation-topic-purpose"
      ],
      "prerequisites": [
        "aivo.world-languages.4.sequence-dialogue-frames",
        "aivo.world-languages.6.audio-main-details"
      ],
      "evidenceStatements": [
        "After a sourced everyday target-language dialogue, identifies its subject, the roles of the speakers, and the practical purpose, supporting each with a phrase or turn through a diagram, notes, or AAC; roles are inferred only from available evidence."
      ]
    },
    {
      "id": "aivo.world-languages.7.infer-video-words",
      "title": "Test the meaning of a word heard in context",
      "description": "I can use a scene and its language to work out an unfamiliar expression.",
      "subject": "world_languages",
      "gradeBand": "7",
      "frameworkRefs": [],
      "subDomain": "interpretive-listening",
      "universeRefs": [
        "u.world-languages.aivo.interpretive-listening.7.infer-video-words"
      ],
      "prerequisites": [
        "aivo.world-languages.5.guess-words-context",
        "aivo.world-languages.6.audio-main-details"
      ],
      "evidenceStatements": [
        "For a short target-language video on a studied topic, proposes a meaning for a new word from nearby language and visual context, considers a verified cognate if the languages share one, and checks the interpretation against a second occurrence or reference."
      ]
    },
    {
      "id": "aivo.world-languages.7.compare-two-texts",
      "title": "Keep two accounts separate while comparing them",
      "description": "I can show what two short texts agree on and what each adds.",
      "subject": "world_languages",
      "gradeBand": "7",
      "frameworkRefs": [],
      "subDomain": "interpretive-reading",
      "universeRefs": [
        "u.world-languages.aivo.interpretive-reading.7.compare-two-texts"
      ],
      "prerequisites": [
        "aivo.world-languages.6.social-post-details",
        "aivo.world-languages.5.guess-words-context"
      ],
      "evidenceStatements": [
        "Reads two authentic target-language texts on a familiar subject, records a shared point and a distinct contribution from each with line/section references, and identifies an apparent difference that may come from audience or scope."
      ]
    },
    {
      "id": "aivo.world-languages.7.infer-word-families",
      "title": "Work from a known word part to a new meaning",
      "description": "I can check whether a familiar part helps me understand a new word in a story.",
      "subject": "world_languages",
      "gradeBand": "7",
      "frameworkRefs": [],
      "subDomain": "interpretive-reading",
      "universeRefs": [
        "u.world-languages.aivo.interpretive-reading.7.infer-word-families"
      ],
      "prerequisites": [
        "aivo.world-languages.5.guess-words-context",
        "aivo.world-languages.3.decode-sound-symbol"
      ],
      "evidenceStatements": [
        "In a leveled target-language narrative, uses a verified word-family relation and sentence context to propose an unfamiliar word’s meaning, tests the fit in the passage, and rejects a misleading visual resemblance when the pattern does not apply."
      ]
    },
    {
      "id": "aivo.world-languages.7.cultural-topic-presentation",
      "title": "Explain a researched cultural example in my own words",
      "description": "I can guide an audience through what my sources show about a cultural topic.",
      "subject": "world_languages",
      "gradeBand": "7",
      "frameworkRefs": [],
      "subDomain": "presentational-speaking",
      "universeRefs": [
        "u.world-languages.aivo.presentational-speaking.7.cultural-topic-presentation"
      ],
      "prerequisites": [
        "aivo.world-languages.6.daily-life-comparison-talk",
        "aivo.world-languages.7.explain-practice-perspective"
      ],
      "evidenceStatements": [
        "Presents a sourced target-language cultural explanation through speech, signs, or learner-composed AAC with visuals, reorganizes information rather than reading copied source sentences, and responds to a factual check by locating the supporting source."
      ]
    },
    {
      "id": "aivo.world-languages.7.record-town-video",
      "title": "Introduce a place for a new audience",
      "description": "I can help language learners picture a school or town through an accessible recording.",
      "subject": "world_languages",
      "gradeBand": "7",
      "frameworkRefs": [],
      "subDomain": "presentational-speaking",
      "universeRefs": [
        "u.world-languages.aivo.presentational-speaking.7.record-town-video"
      ],
      "prerequisites": [
        "aivo.world-languages.6.narrate-picture-sequence",
        "aivo.world-languages.6.daily-life-comparison-talk"
      ],
      "evidenceStatements": [
        "Creates a private target-language video or narrated visual tour of a chosen or fictional place, links descriptions to at least three features, and includes target-language AAC narration/captions as needed; personal locations and faces need not appear."
      ]
    },
    {
      "id": "aivo.world-languages.7.descriptive-place-paragraph",
      "title": "Vary how a description develops",
      "description": "I can start sentences in different ways while keeping a place or event clear.",
      "subject": "world_languages",
      "gradeBand": "7",
      "frameworkRefs": [],
      "subDomain": "presentational-writing",
      "universeRefs": [
        "u.world-languages.aivo.presentational-writing.7.descriptive-place-paragraph"
      ],
      "prerequisites": [
        "aivo.world-languages.4.illustrated-place-description",
        "aivo.world-languages.6.connected-paragraph-transitions"
      ],
      "evidenceStatements": [
        "Composes a target-language paragraph about a chosen place/event using at least three distinct sentence openings, precise relevant details, and stable references; checks that varied openings preserve the intended meaning and revises any that change it."
      ]
    },
    {
      "id": "aivo.world-languages.7.photo-essay-captions",
      "title": "Make images and words develop a cultural account",
      "description": "I can let each caption add something that a picture alone cannot show.",
      "subject": "world_languages",
      "gradeBand": "7",
      "frameworkRefs": [],
      "subDomain": "presentational-writing",
      "universeRefs": [
        "u.world-languages.aivo.presentational-writing.7.photo-essay-captions"
      ],
      "prerequisites": [
        "aivo.world-languages.6.blog-post-comparison",
        "aivo.world-languages.7.compare-regional-holiday"
      ],
      "evidenceStatements": [
        "Builds a short target-language photo essay using permission-appropriate supplied images, writes connected captions that identify context and develop a documented cultural topic, and attributes images and factual claims through text or AAC-composed labels."
      ]
    },
    {
      "id": "aivo.world-languages.7.distinguish-script-variants",
      "title": "Recognize a word across different styles",
      "description": "I can find the same written forms even when their appearance changes.",
      "subject": "world_languages",
      "gradeBand": "7",
      "frameworkRefs": [],
      "subDomain": "scripts-writing-systems",
      "universeRefs": [
        "u.world-languages.aivo.scripts-writing-systems.7.distinguish-script-variants"
      ],
      "prerequisites": [
        "aivo.world-languages.4.read-without-romanization",
        "aivo.world-languages.6.use-script-dictionary"
      ],
      "evidenceStatements": [
        "Matches verified print, cursive, or display variants from authentic target-script materials, identifies the stable features supporting two matches, and marks an ambiguous form for checking rather than guessing from decoration."
      ]
    },
    {
      "id": "aivo.world-languages.7.self-correct-spelling",
      "title": "Use a pattern to repair my own written form",
      "description": "I can find a spelling or character choice that does not fit what I meant.",
      "subject": "world_languages",
      "gradeBand": "7",
      "frameworkRefs": [],
      "subDomain": "scripts-writing-systems",
      "universeRefs": [
        "u.world-languages.aivo.scripts-writing-systems.7.self-correct-spelling"
      ],
      "prerequisites": [
        "aivo.world-languages.4.spell-without-model",
        "aivo.world-languages.6.use-script-dictionary"
      ],
      "evidenceStatements": [
        "Reviews a learner-composed target-language passage for familiar orthographic patterns, corrects two spelling/character errors or explains why suspect forms are valid, and records the pattern or reference that supports each decision."
      ]
    },
    {
      "id": "aivo.world-languages.8.document-community-connections",
      "title": "Keep an accurate record of a language connection",
      "description": "I can show what I learned through an exchange with people who use the language.",
      "subject": "world_languages",
      "gradeBand": "8",
      "frameworkRefs": [],
      "subDomain": "connections-comparisons-communities",
      "universeRefs": [
        "u.world-languages.aivo.connections-comparisons-communities.8.document-community-connections"
      ],
      "prerequisites": [
        "aivo.world-languages.6.use-language-community",
        "aivo.world-languages.7.weekend-plans-conversation"
      ],
      "evidenceStatements": [
        "Participates in a supervised, consented target-language interview, event exchange, or private digital conversation using speech/text/AAC, records the purpose, contribution and response, and reflects on one communication adjustment without storing private identifiers."
      ]
    },
    // graph_local_entry_point: cross-cutting strategy reflection uses the learner's own work from any accessible language mode; no completed class exchange or advanced cultural presentation is necessary.
    {
      "id": "aivo.world-languages.8.set-proficiency-goal",
      "title": "Choose a next language goal from evidence",
      "description": "I can find a strategy that helped me and decide what I want to be able to do next.",
      "subject": "world_languages",
      "gradeBand": "8",
      "frameworkRefs": [],
      "subDomain": "connections-comparisons-communities",
      "universeRefs": [
        "u.world-languages.aivo.connections-comparisons-communities.8.set-proficiency-goal"
      ],
      "prerequisites": [],
      "entryPoint": true,
      "evidenceStatements": [
        "Compares work from two language-learning strategies, identifies a supported strength and difficulty, and sets an observable next communication goal with a practice method and later review point; a task success is not reported as an official proficiency rating."
      ]
    },
    {
      "id": "aivo.world-languages.8.adjust-cultural-register",
      "title": "Adapt a greeting without losing my boundaries",
      "description": "I can choose a message and gesture that fit the people and setting in front of me.",
      "subject": "world_languages",
      "gradeBand": "8",
      "frameworkRefs": [],
      "subDomain": "culture",
      "universeRefs": [
        "u.world-languages.aivo.culture.8.adjust-cultural-register"
      ],
      "prerequisites": [
        "aivo.world-languages.4.roleplay-daily-customs",
        "aivo.world-languages.7.analyze-formality-systems"
      ],
      "evidenceStatements": [
        "In two sourced cultural scenarios differing in relationship or formality, selects suitable target-language greetings, address/register choices, and optional gestures, explains a cue behind the change, and honors a partner’s stated preference through speech/text/AAC."
      ]
    },
    {
      "id": "aivo.world-languages.8.geography-history-shapes",
      "title": "Link a practice with its documented setting",
      "description": "I can explain a possible connection between a community’s history, place, and an activity or object.",
      "subject": "world_languages",
      "gradeBand": "8",
      "frameworkRefs": [],
      "subDomain": "culture",
      "universeRefs": [
        "u.world-languages.aivo.culture.8.geography-history-shapes"
      ],
      "prerequisites": [
        "aivo.world-languages.7.explain-practice-perspective",
        "aivo.world-languages.7.crossclass-target-sources"
      ],
      "evidenceStatements": [
        "Uses a map, historical account, and participant/context source to explain in the target language how geography and a historical event influenced one cultural product/practice; distinguishes supported influence from a convenient but unverified causal story."
      ]
    },
    {
      "id": "aivo.world-languages.8.exchange-opinions-reasons",
      "title": "Make disagreement understandable",
      "description": "I can respond to an opinion with a reason that shows why I agree or differ.",
      "subject": "world_languages",
      "gradeBand": "8",
      "frameworkRefs": [],
      "subDomain": "interpersonal-communication",
      "universeRefs": [
        "u.world-languages.aivo.interpersonal-communication.8.exchange-opinions-reasons"
      ],
      "prerequisites": [
        "aivo.world-languages.4.likes-dislikes-exchange",
        "aivo.world-languages.7.weekend-plans-conversation"
      ],
      "evidenceStatements": [
        "In a target-language exchange about familiar music, sport, or media, states a position, responds to a partner’s different position with a relevant reason sentence, and acknowledges a point of agreement through speech, text, sign, or AAC."
      ]
    },
    {
      "id": "aivo.world-languages.8.travel-roleplay-sentences",
      "title": "Work through a travel exchange in complete messages",
      "description": "I can get the details of a pretend journey or meal clear with another person.",
      "subject": "world_languages",
      "gradeBand": "8",
      "frameworkRefs": [],
      "subDomain": "interpersonal-communication",
      "universeRefs": [
        "u.world-languages.aivo.interpersonal-communication.8.travel-roleplay-sentences"
      ],
      "prerequisites": [
        "aivo.world-languages.6.shopping-roleplay",
        "aivo.world-languages.7.give-simple-directions"
      ],
      "evidenceStatements": [
        "In a target-language ticket-counter or restaurant simulation, asks and answers complete-sentence questions about the needed item/service, confirms a date/quantity/price detail, and corrects a mismatch through speech, text, or learner-built AAC."
      ]
    },
    {
      "id": "aivo.world-languages.8.distinguish-time-frames",
      "title": "Hear when an event belongs",
      "description": "I can place someone’s message before now, now, or after now using the language clues.",
      "subject": "world_languages",
      "gradeBand": "8",
      "frameworkRefs": [],
      "subDomain": "interpretive-listening",
      "universeRefs": [
        "u.world-languages.aivo.interpretive-listening.8.distinguish-time-frames"
      ],
      "prerequisites": [
        "aivo.world-languages.6.audio-main-details",
        "aivo.world-languages.7.conversation-topic-purpose"
      ],
      "evidenceStatements": [
        "Hears target-language sentences about memories and plans, assigns events to past/present/future on a timeline, and identifies the verb, particle, adverb, or contextual cue that supports each decision through annotation or AAC."
      ]
    },
    {
      "id": "aivo.world-languages.8.summarize-podcast-segment",
      "title": "Recover a segment’s main points",
      "description": "I can give a short account of what a recording says without adding my own facts.",
      "subject": "world_languages",
      "gradeBand": "8",
      "frameworkRefs": [],
      "subDomain": "interpretive-listening",
      "universeRefs": [
        "u.world-languages.aivo.interpretive-listening.8.summarize-podcast-segment"
      ],
      "prerequisites": [
        "aivo.world-languages.6.audio-main-details",
        "aivo.world-languages.7.infer-video-words"
      ],
      "evidenceStatements": [
        "After an authentic target-language audio/video segment on a studied theme, produces a concise main-point account through text, speech, or AAC and anchors each point to a replayed passage; distinguishes the speaker’s statement from the learner’s comment."
      ]
    },
    {
      "id": "aivo.world-languages.8.narrative-time-frames",
      "title": "Locate a story’s shifts in time",
      "description": "I can follow when a written story moves from a memory to the present or a plan.",
      "subject": "world_languages",
      "gradeBand": "8",
      "frameworkRefs": [],
      "subDomain": "interpretive-reading",
      "universeRefs": [
        "u.world-languages.aivo.interpretive-reading.8.narrative-time-frames"
      ],
      "prerequisites": [
        "aivo.world-languages.4.sequence-story-events",
        "aivo.world-languages.7.infer-word-families"
      ],
      "evidenceStatements": [
        "Reads a short target-language narrative with past/present/future references, places its events on a timeline, and marks the actual linguistic or context signals of each shift; does not assume every language marks time through verb inflection."
      ]
    },
    {
      "id": "aivo.world-languages.8.summarize-article-points",
      "title": "Keep an article’s main information intact",
      "description": "I can make a shorter version that preserves an article’s important points.",
      "subject": "world_languages",
      "gradeBand": "8",
      "frameworkRefs": [],
      "subDomain": "interpretive-reading",
      "universeRefs": [
        "u.world-languages.aivo.interpretive-reading.8.summarize-article-points"
      ],
      "prerequisites": [
        "aivo.world-languages.6.social-post-details",
        "aivo.world-languages.7.compare-two-texts"
      ],
      "evidenceStatements": [
        "Reads a straightforward authentic target-language article on a studied topic, produces an original summary retaining its main points and relationships, and checks for and removes any unsupported inference or unnecessary peripheral example through text/AAC revision."
      ]
    },
    {
      "id": "aivo.world-languages.8.narrate-past-story",
      "title": "Make a past event clear to listeners",
      "description": "I can tell how an earlier event unfolded using words that keep its time clear.",
      "subject": "world_languages",
      "gradeBand": "8",
      "frameworkRefs": [],
      "subDomain": "presentational-speaking",
      "universeRefs": [
        "u.world-languages.aivo.presentational-speaking.8.narrate-past-story"
      ],
      "prerequisites": [
        "aivo.world-languages.6.narrate-picture-sequence",
        "aivo.world-languages.8.distinguish-time-frames"
      ],
      "evidenceStatements": [
        "Narrates a real or fictional past event in connected target-language sentences through speech or learner-generated AAC, uses verified time expressions/constructions, and maintains clear event order when a listener asks for clarification."
      ]
    },
    {
      "id": "aivo.world-languages.8.opinion-talk-reasons",
      "title": "Build a small case for a preference",
      "description": "I can give an audience two reasons for my choice and bring my message to a clear end.",
      "subject": "world_languages",
      "gradeBand": "8",
      "frameworkRefs": [],
      "subDomain": "presentational-speaking",
      "universeRefs": [
        "u.world-languages.aivo.presentational-speaking.8.opinion-talk-reasons"
      ],
      "prerequisites": [
        "aivo.world-languages.7.cultural-topic-presentation",
        "aivo.world-languages.8.exchange-opinions-reasons"
      ],
      "evidenceStatements": [
        "Presents a target-language opinion about a familiar option through voice, signs, or AAC, gives two distinct relevant reasons, and ends with a line that returns to the chosen position without simply replaying the opening."
      ]
    },
    {
      "id": "aivo.world-languages.8.opinion-paragraph-reasons",
      "title": "Write a position a reader can follow",
      "description": "I can put my choice and its support into one purposeful paragraph.",
      "subject": "world_languages",
      "gradeBand": "8",
      "frameworkRefs": [],
      "subDomain": "presentational-writing",
      "universeRefs": [
        "u.world-languages.aivo.presentational-writing.8.opinion-paragraph-reasons"
      ],
      "prerequisites": [
        "aivo.world-languages.6.connected-paragraph-transitions",
        "aivo.world-languages.8.exchange-opinions-reasons"
      ],
      "evidenceStatements": [
        "Opens a target-language paragraph with a clear choice, develops two distinct points that justify it, and brings the paragraph back to that choice at the end; checks that each supporting point is relevant and that a connector does not imply evidence the writer has not supplied."
      ]
    },
    {
      "id": "aivo.world-languages.8.past-event-narrative",
      "title": "Keep past time clear in a written account",
      "description": "I can write about an earlier event without confusing when its actions happened.",
      "subject": "world_languages",
      "gradeBand": "8",
      "frameworkRefs": [],
      "subDomain": "presentational-writing",
      "universeRefs": [
        "u.world-languages.aivo.presentational-writing.8.past-event-narrative"
      ],
      "prerequisites": [
        "aivo.world-languages.7.descriptive-place-paragraph",
        "aivo.world-languages.8.narrative-time-frames"
      ],
      "evidenceStatements": [
        "Writes a target-language paragraph about a chosen real or fictional past event, uses the course’s verified past-time constructions for familiar verbs, and checks time consistency and repairs any mismatch through typing/AAC or scribing; languages without tense inflection use their appropriate lexical/aspectual resources."
      ]
    },
    {
      "id": "aivo.world-languages.8.explain-script-history",
      "title": "Connect a writing system with its development",
      "description": "I can show how a script changed or traveled and what its signs represent.",
      "subject": "world_languages",
      "gradeBand": "8",
      "frameworkRefs": [],
      "subDomain": "scripts-writing-systems",
      "universeRefs": [
        "u.world-languages.aivo.scripts-writing-systems.8.explain-script-history"
      ],
      "prerequisites": [
        "aivo.world-languages.7.distinguish-script-variants",
        "aivo.world-languages.3.decode-sound-symbol"
      ],
      "evidenceStatements": [
        "Uses a verified timeline and sample forms to explain one development/spread of the target script and how selected signs encode sounds or meaningful units, citing the examples through an accessible mini-exhibit; avoids claiming the script is uniformly one type."
      ]
    },
    {
      "id": "aivo.world-languages.8.read-handwritten-script",
      "title": "Recover meaning from an unfamiliar hand or style",
      "description": "I can use context and stable letter features to understand someone else’s writing.",
      "subject": "world_languages",
      "gradeBand": "8",
      "frameworkRefs": [],
      "subDomain": "scripts-writing-systems",
      "universeRefs": [
        "u.world-languages.aivo.scripts-writing-systems.8.read-handwritten-script"
      ],
      "prerequisites": [
        "aivo.world-languages.7.distinguish-script-variants",
        "aivo.world-languages.4.scan-authentic-details"
      ],
      "evidenceStatements": [
        "Reads a sourced handwritten or stylized target-script note/menu/sign, recovers its requested details, and checks an ambiguous form against context or a reference; uses enlarged/tactile-accessible presentation where feasible without a speed requirement."
      ]
    },
  ],
};
