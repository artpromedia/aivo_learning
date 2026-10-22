/**
 * Echo (speech & language) — draft supplements, PENDING HUMAN REVIEW.
 *
 * Two communication objectives in the K speech pack that every functioning
 * level can honestly work on, because neither requires speech:
 *   - `asha.early.aac.request` (request items via AAC, reach, gaze or
 *     words): reflection evidence for every level, plus non-verbal and
 *     pre-symbolic independent, guided and transfer routines;
 *   - `asha.early.convo.turn` (take a turn in a short conversation):
 *     instruction, guided practice, transfer and a three-turn conversation
 *     record, with turn-taking games for pre-symbolic learners.
 * Requesting (AAC/Request) and turn-taking (Pragmatics) are sibling skills:
 * neither is a prerequisite of the other. Articulation is deliberately NOT
 * extended to non-verbal levels — it measures speech production.
 */
import type { DraftPackSupplement } from "../draft-supplements.js";
import { LEVELS_ALL, criterion, levels, rubric } from "./helpers.js";

const speechK: DraftPackSupplement = {
  packId: "speech-k-fall-2026",
  packVersion: "2.0.0",
  status: "draft_pending_review",
  authoredBy: "agent",
  rationale:
    "aac.request lacks reflection evidence at every level and non-verbal / pre-symbolic practice and transfer; convo.turn lacks instruction, guided practice and transfer at every level. These nine activities close both loops at all five functioning levels.",
  activities: [
    {
      id: "draft-speech-k-aac-guided-01",
      title: "Bubbles: ask for MORE",
      skillId: "asha.early.aac.request",
      type: "tap",
      phase: "guided_practice",
      prompt:
        "Let's practice asking together. I blow bubbles — pop, pop, pop! Now I stop and wait. If you want the bubbles again, tap or say the word that asks for them.",
      difficulty: "intro",
      choices: [
        { id: "more", label: "MORE", correct: true },
        { id: "all-done", label: "ALL DONE", correct: false },
        { id: "no", label: "NO", correct: false },
      ],
      adaptations: {
        functioningLevels: levels(LEVELS_ALL),
        variants: {
          LOW_VERBAL: {
            prompt: "Bubbles stopped. Want more? Tap MORE.",
            responseMode: "pointing",
            supports: ["words speak when touched", "bubbles restart the moment MORE is chosen"],
          },
          NON_VERBAL: {
            prompt: "The bubbles stopped. Press MORE on your talker to start them again.",
            responseMode: "aac_symbol",
            supports: ["MORE symbol enlarged on the talker page", "bubbles restart the moment MORE is pressed"],
          },
          PRE_SYMBOLIC: {
            prompt:
              "Facilitator: blow bubbles, then stop and hold the wand in view. Wait. Treat any reach, look, vocalization, or switch press toward the wand as the ask; say 'more bubbles!' and blow again right away. Repeat the pause several times.",
            responseMode: "gesture",
            supports: ["real bubble routine with planned pauses", "pause-and-wait request script"],
          },
        },
      },
    },
    {
      id: "draft-speech-k-aac-ind-01",
      title: "Build the glue ask",
      skillId: "asha.early.aac.request",
      type: "drag_drop",
      phase: "independent_practice",
      prompt:
        "Art time! You need the glue stick, and it is in the supply bin across the table. Build your ask on the sentence strip all by yourself: I + WANT + GLUE.",
      difficulty: "core",
      assetRefs: ["img-sentence-strip"],
      choices: [
        { id: "i", label: "I", value: "slot-1" },
        { id: "want", label: "WANT", value: "slot-2" },
        { id: "glue", label: "GLUE", value: "slot-3" },
      ],
      adaptations: {
        functioningLevels: levels(LEVELS_ALL),
        variants: {
          LOW_VERBAL: {
            prompt: "Need glue. Drag WANT and GLUE onto the strip.",
            responseMode: "manipulation",
            supports: ["two-symbol strip (WANT + GLUE) earns full credit", "cells speak when placed"],
          },
          NON_VERBAL: {
            prompt: "Press I, WANT, GLUE on your talker so the strip speaks your ask.",
            responseMode: "aac_symbol",
            supports: ["glue symbol added to the talker page", "strip voices the finished ask"],
          },
          PRE_SYMBOLIC: {
            prompt:
              "Facilitator: hold the glue stick and a crayon in view but out of reach during a real art activity. Wait. Honor a reach, gaze, or vocalization toward the glue as the ask — hand it over immediately while voicing 'I want glue!'",
            responseMode: "gesture",
            supports: ["two real art items in view", "facilitator voices the sentence the learner's body asked"],
          },
        },
      },
    },
    {
      id: "draft-speech-k-aac-trans-01",
      title: "Asking at the library",
      skillId: "asha.early.aac.request",
      type: "multiple_choice",
      phase: "transfer",
      prompt:
        "New place: the library! The dinosaur book you want is on a high shelf, and the librarian is standing nearby. Which ask gets you the book?",
      difficulty: "stretch",
      tags: ["context:library"],
      choices: [
        { id: "ask-librarian", label: "Look at the librarian and say or tap: I want the dinosaur book, please", correct: true },
        { id: "climb", label: "Climb up the shelves to grab it", correct: false },
        { id: "cry", label: "Cry until someone notices", correct: false },
      ],
      adaptations: {
        functioningLevels: levels(LEVELS_ALL),
        variants: {
          LOW_VERBAL: {
            prompt: "Book is up high. Tap the best ask. (Want book, please works too!)",
            responseMode: "selection",
            supports: ["choices spoken aloud one at a time", "two-word ask modeled as an equal answer"],
          },
          NON_VERBAL: {
            prompt: "Tap the picture of the best way to ask the librarian — pointing at the book while looking at her counts!",
            responseMode: "selection",
            supports: ["each choice illustrated", "point-and-look modeled as a full ask"],
          },
          PRE_SYMBOLIC: {
            prompt:
              "Facilitator: in a new setting (library corner or playground), hold a favorite item in view but out of reach. Wait. Honor any reach, gaze, or vocalization toward it as the ask and give it at once while voicing the request.",
            responseMode: "gesture",
            supports: ["favorite item in a new setting", "pause-and-wait request script"],
          },
        },
      },
    },
    {
      id: "draft-speech-k-aac-summ-01",
      title: "Ask or comment?",
      skillId: "asha.early.aac.request",
      type: "multiple_choice",
      phase: "summative",
      prompt:
        "Show what you know! At the snack table there are apples and pretzels, and you want pretzels. Which one is an ASK that tells the helper who wants what?",
      difficulty: "core",
      choices: [
        { id: "ask", label: "I want pretzels, please.", correct: true },
        { id: "comment", label: "Pretzels are crunchy.", correct: false },
        { id: "unrelated", label: "I like the blue table.", correct: false },
      ],
      rubric: rubric(
        criterion(
          "request-form",
          "Produces or selects a request that names the wanted item (words, talker, or a clear point-and-look)",
          "Selects a comment or unrelated message, or makes no request.",
          "Requests the item with one cue or model.",
          "Requests the item independently with a complete message for the level (sentence, two-symbol ask, or point-and-look).",
        ),
        criterion(
          "directs-listener",
          "Directs the request to the listener (looks at, turns toward, or touches the helper)",
          "Request is not directed to anyone.",
          "Directs the request to the helper after a prompt.",
          "Directs the request to the helper without prompting.",
        ),
      ),
      adaptations: {
        functioningLevels: levels(LEVELS_ALL),
        variants: {
          LOW_VERBAL: {
            prompt: "Want pretzels. Tap the ask.",
            responseMode: "selection",
            supports: ["choices spoken aloud on touch", "WANT symbol beside the ask choice"],
          },
          NON_VERBAL: {
            prompt: "Tap the card that ASKS for pretzels — the one with the WANT symbol.",
            responseMode: "selection",
            supports: ["symbol-supported answer cards", "no spoken response required"],
          },
          PRE_SYMBOLIC: {
            prompt:
              "Facilitator: across five snack opportunities, offer two real foods in view and wait. Record each reach, gaze, or vocalization request and whether it was directed to you on the observation checklist.",
            responseMode: "gesture",
            supports: ["two-food snack routine", "five-opportunity request observation checklist"],
          },
        },
      },
    },
    {
      id: "draft-speech-k-turn-inst-01",
      title: "Conversations go back and forth",
      skillId: "asha.early.convo.turn",
      type: "narration",
      phase: "instruction",
      prompt:
        "A conversation is like rolling a ball back and forth. When your friend talks, it is their turn: you look and listen. When they stop and look at you, the ball rolls to YOU — say, sign, or tap something about the SAME thing they talked about. Then roll it back, maybe with a question. Back and forth, back and forth: that is a conversation.",
      difficulty: "intro",
      adaptations: {
        functioningLevels: levels(LEVELS_ALL),
        variants: {
          LOW_VERBAL: {
            prompt: "Friend talks: listen. Friend stops: your turn. Point to whose turn it is.",
            responseMode: "pointing",
            supports: ["'my turn' / 'your turn' cards light up", "one-phrase audio chunks"],
          },
          NON_VERBAL: {
            prompt: "Watch the turn arrow swing between the two friends. Tap the friend whose turn it is.",
            responseMode: "pointing",
            supports: ["animated turn arrow", "no spoken response required"],
          },
          PRE_SYMBOLIC: {
            prompt:
              "Facilitator: sit face to face and roll a ball to the learner, saying 'your turn!' Wait. Any push, touch, vocalization, or switch press back is the learner's turn — roll it back at once with 'my turn!' Keep the back-and-forth going as long as the learner stays engaged.",
            responseMode: "manipulation",
            supports: ["ball-rolling turn game", "my-turn / your-turn narration script"],
          },
        },
      },
    },
    {
      id: "draft-speech-k-turn-guided-01",
      title: "Leo's beach news",
      skillId: "asha.early.convo.turn",
      type: "multiple_choice",
      phase: "guided_practice",
      prompt:
        "Let's practice together. Leo says, 'I went to the beach!' Then he stops talking and looks at you. It's your turn — which turn stays on Leo's topic?",
      difficulty: "intro",
      choices: [
        { id: "on-topic", label: "Say or tap: 'Did you swim?'", correct: true },
        { id: "off-topic", label: "Say or tap: 'I want a cookie.'", correct: false },
        { id: "silent", label: "Look away and say nothing", correct: false },
      ],
      adaptations: {
        functioningLevels: levels(LEVELS_ALL),
        variants: {
          LOW_VERBAL: {
            prompt: "Leo talked about the beach. Your turn. Tap the beach answer.",
            responseMode: "selection",
            supports: ["beach picture beside the on-topic choice", "choices spoken aloud one at a time"],
          },
          NON_VERBAL: {
            prompt: "Leo's picture shows the beach. Press a beach message on your talker to take your turn.",
            responseMode: "aac_symbol",
            supports: ["beach topic page opened on the talker", "turn arrow points to the learner"],
          },
          PRE_SYMBOLIC: {
            prompt:
              "Facilitator: play a pause game such as pat-a-cake or tickles. Stop partway and wait with an expectant look. Any movement, vocalization, or look that asks to continue is the learner's turn — respond right away and continue.",
            responseMode: "gesture",
            supports: ["interactive pause game", "expectant-wait turn script"],
          },
        },
      },
    },
    {
      id: "draft-speech-k-turn-ind-01",
      title: "Put the truck talk in order",
      skillId: "asha.early.convo.turn",
      type: "drag_drop",
      phase: "independent_practice",
      prompt:
        "Build a back-and-forth conversation all by yourself. Drag the turns into order: the friend says 'I have a red truck,' then you say 'Cool! Does it go fast?', then the friend answers 'Yes, super fast!'",
      difficulty: "core",
      choices: [
        { id: "friend-1", label: "Friend: I have a red truck.", value: "slot-1" },
        { id: "you", label: "You: Cool! Does it go fast?", value: "slot-2" },
        { id: "friend-2", label: "Friend: Yes, super fast!", value: "slot-3" },
      ],
      adaptations: {
        functioningLevels: levels(LEVELS_ALL),
        variants: {
          LOW_VERBAL: {
            prompt: "Friend, you, friend. Drag the turns in order.",
            responseMode: "manipulation",
            supports: ["each turn card speaks on touch", "speaker faces on the slots"],
          },
          NON_VERBAL: {
            prompt: "Drag the speech-bubble cards onto the friend, you, friend spots.",
            responseMode: "manipulation",
            supports: ["speaker-face slots", "snap-to-slot assistance"],
          },
          PRE_SYMBOLIC: {
            prompt:
              "Facilitator: play a car-ramp turn game. Send the car down the ramp, then hand it to the learner and wait. Any release, push, or vocalization is the learner's turn; take your turn right away. Count the turns in a row.",
            responseMode: "manipulation",
            supports: ["toy car and ramp", "consecutive-turn tally"],
          },
        },
      },
    },
    {
      id: "draft-speech-k-turn-trans-01",
      title: "A turn on a video call with Grandma",
      skillId: "asha.early.convo.turn",
      type: "multiple_choice",
      phase: "transfer",
      prompt:
        "New place: a video call! Grandma says, 'I baked cookies today!' and then waits for you. Which is a good turn?",
      difficulty: "stretch",
      tags: ["context:video-call"],
      choices: [
        { id: "yum", label: "Say or tap: 'Yum! What kind?'", correct: true },
        { id: "hang-up", label: "Hang up the call", correct: false },
        { id: "stare", label: "Keep watching the screen without answering", correct: false },
      ],
      adaptations: {
        functioningLevels: levels(LEVELS_ALL),
        variants: {
          LOW_VERBAL: {
            prompt: "Grandma baked cookies. Your turn — tap a cookie answer.",
            responseMode: "selection",
            supports: ["cookie picture beside the on-topic choice", "choices spoken aloud"],
          },
          NON_VERBAL: {
            prompt: "Grandma is waiting. Press 'Yum! What kind?' on your talker.",
            responseMode: "aac_symbol",
            supports: ["call topic page on the talker", "turn arrow points to the learner"],
          },
          PRE_SYMBOLIC: {
            prompt:
              "Facilitator: during a real video or phone call with a familiar person, ask them to pause after speaking. Any smile, wave, vocalization, or switch press toward the screen is the learner's turn — the caller answers it right away.",
            responseMode: "gesture",
            supports: ["real call with a familiar person", "caller pause-and-respond script"],
          },
        },
      },
    },
    {
      id: "draft-speech-k-turn-summ-01",
      title: "Three turns about a favorite toy",
      skillId: "asha.early.convo.turn",
      type: "voice",
      phase: "summative",
      freeForm: true,
      prompt:
        "Let's have a real conversation about your favorite toy. I'll start, then it's your turn, then mine, then yours again. Ready? 'I have a teddy bear named Bo. What toy do you like?'",
      difficulty: "core",
      rubric: rubric(
        criterion(
          "turn-count",
          "Takes turns in a back-and-forth exchange (words, talker, signs, or actions)",
          "Takes no turn, or one turn only with full physical prompting.",
          "Takes one or two turns with cues.",
          "Takes at least two turns in a row without cues.",
        ),
        criterion(
          "on-topic",
          "Keeps turns on the shared topic",
          "Turns are off topic or unrelated to the partner.",
          "One turn stays on topic, or turns stay on topic after a reminder.",
          "Every turn stays on the toy topic, including a question or comment back.",
        ),
      ),
      adaptations: {
        functioningLevels: levels(LEVELS_ALL),
        variants: {
          LOW_VERBAL: {
            prompt: "Toy talk. My turn: teddy. Your turn: say your toy — one word. Then tell me one more word.",
            responseMode: "single_word",
            supports: ["single-word turns earn full credit", "turn arrow shows whose turn it is"],
          },
          NON_VERBAL: {
            prompt: "Toy talk on your talker: press your toy, then press a word about it when the turn comes back to you.",
            responseMode: "aac_symbol",
            supports: ["toy topic page on the talker", "turn arrow shows whose turn it is"],
          },
          PRE_SYMBOLIC: {
            prompt:
              "Facilitator: share the learner's favorite toy in a turn game (hand it over, wait, take it back with a comment, hand it over again). Record the number of consecutive turns the learner takes by action, gaze, or vocalization.",
            responseMode: "gesture",
            supports: ["learner's favorite toy", "consecutive-turn observation record"],
          },
        },
      },
    },
  ],
};

/** Echo supplements (one per pack version). */
export const ECHO_DRAFT_SUPPLEMENTS: readonly DraftPackSupplement[] = [speechK];
