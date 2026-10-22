/**
 * Cadence (music) — draft supplements, PENDING HUMAN REVIEW.
 *
 * The reviewed K music pack has a complete steady-beat loop only at
 * STANDARD/SUPPORTED (its low-verbal items ask for gesture, which the
 * low-verbal response set does not include). These items extend two
 * unrelated objectives — neither is a prerequisite of the other — to every
 * level:
 *   - `perform.steady_beat` (MU:Pr4.2.K, Performing);
 *   - `respond.fast_slow` (MU:Re7.2.K, Responding), which also gains a
 *     transfer item at every level.
 * Pre-symbolic work uses real drums, shakers and whole-body rocking, as the
 * reviewed pack does.
 */
import type { DraftPackSupplement } from "../draft-supplements.js";
import { LEVELS_ALL, LEVELS_STD_TO_LV, criterion, levels, rubric } from "./helpers.js";

const musicK: DraftPackSupplement = {
  packId: "music-k-fall-2026",
  packVersion: "2.0.0",
  status: "draft_pending_review",
  authoredBy: "agent",
  rationale:
    "steady_beat lacks low-verbal instruction and independent, transfer and reflection items at LOW_VERBAL, NON_VERBAL and PRE_SYMBOLIC; fast_slow lacks a transfer item at every level and low-verbal / pre-symbolic guided and reflection items. These seven activities complete both loops at every level.",
  activities: [
    {
      id: "draft-music-k-beat-inst-01",
      title: "See the beat, tap the beat",
      skillId: "ncas.music.k2.perform.steady_beat",
      type: "narration",
      phase: "instruction",
      prompt:
        "You can SEE a steady beat, too. Watch the four hearts light up one at a time: light... light... light... light. The same amount of time between every heart — never rushing, never waiting too long. Tap each heart the moment it lights up, and your taps make a steady beat.",
      difficulty: "intro",
      assetRefs: ["img-beat-hearts"],
      adaptations: {
        functioningLevels: levels(LEVELS_STD_TO_LV),
        variants: {
          LOW_VERBAL: {
            prompt: "Hearts light up, one, one, one, one. Tap each heart when it lights.",
            responseMode: "pointing",
            supports: ["light-up pacing hearts", "no words required — tapping is the answer"],
          },
        },
      },
    },
    {
      id: "draft-music-k-beat-ind-01",
      title: "Build your own steady beat",
      skillId: "ncas.music.k2.perform.steady_beat",
      type: "drag_drop",
      phase: "independent_practice",
      prompt:
        "Build a steady beat all by yourself: drag one drum dot onto each of the four evenly spaced beat lines — one dot per line, no bunching, no gaps. Then pat your knees along with your dots.",
      difficulty: "core",
      assetRefs: ["img-beat-hearts"],
      choices: [
        { id: "dot-1", label: "Drum dot", value: "line-1" },
        { id: "dot-2", label: "Drum dot", value: "line-2" },
        { id: "dot-3", label: "Drum dot", value: "line-3" },
        { id: "dot-4", label: "Drum dot", value: "line-4" },
      ],
      adaptations: {
        functioningLevels: levels(LEVELS_ALL),
        variants: {
          LOW_VERBAL: {
            prompt: "One dot on each line. Drag the dots.",
            responseMode: "manipulation",
            supports: ["beat lines glow in order", "each dot plays a drum sound when placed"],
          },
          NON_VERBAL: {
            prompt: "Drag a drum dot onto each glowing line, then watch your dots play back.",
            responseMode: "manipulation",
            supports: ["snap-to-line assistance", "playback of the learner's pattern"],
          },
          PRE_SYMBOLIC: {
            prompt:
              "Facilitator: play a steady beat on a hand drum and place a second drum in front of the learner. Guide the learner's hand to strike on each beat, fading support. Record how many beats in a row the learner plays with you.",
            responseMode: "manipulation",
            supports: ["two hand drums", "consecutive-beat tally"],
          },
        },
      },
    },
    {
      id: "draft-music-k-beat-trans-01",
      title: "The jump-rope beat",
      skillId: "ncas.music.k2.perform.steady_beat",
      type: "multiple_choice",
      phase: "transfer",
      prompt:
        "New place: the playground! Two kids turn a long jump rope while everyone chants 'Teddy bear, teddy bear, turn around.' For jumpers to stay safe, the rope must hit the ground on a steady beat. Which sound shows a steady jump-rope beat?",
      difficulty: "stretch",
      tags: ["context:jump-rope"],
      choices: [
        { id: "even", label: "Slap... slap... slap... slap — even, like a clock", correct: true },
        { id: "gap", label: "Slap-slap-slap, then a long wait, then slap", correct: false },
        { id: "once", label: "One slap, and then the rope stops", correct: false },
      ],
      adaptations: {
        functioningLevels: levels(LEVELS_ALL),
        variants: {
          LOW_VERBAL: {
            prompt: "Listen to the three rope sounds. Tap the even one.",
            responseMode: "pointing",
            supports: ["each choice plays its rope rhythm", "clock icon beside the item"],
          },
          NON_VERBAL: {
            prompt: "Tap the dot row that matches the clock — every rope slap evenly spaced.",
            responseMode: "selection",
            supports: ["dot-row pictures for each rhythm", "rhythm plays on touch"],
          },
          PRE_SYMBOLIC: {
            prompt:
              "Facilitator: walk with the learner down a hallway while you tap a steady beat on a drum, stepping or rolling on each beat. Pause the drum, then restart it; observe whether the learner's steps, rocking, or arm swings return to the beat.",
            responseMode: "gesture",
            supports: ["hand drum for a walking beat", "pause-and-restart observation"],
          },
        },
      },
    },
    {
      id: "draft-music-k-beat-summ-01",
      title: "Draw a steady beat",
      skillId: "ncas.music.k2.perform.steady_beat",
      type: "draw",
      phase: "summative",
      freeForm: true,
      prompt:
        "Show what you know! Draw four hearts in a row, the same distance apart, to show a steady beat. Then pat your knees once for each heart.",
      difficulty: "core",
      rubric: rubric(
        criterion(
          "even-spacing",
          "Represents a steady beat with evenly spaced marks",
          "Marks are bunched or missing; no even pattern.",
          "Mostly even marks with one uneven gap, or even after a model.",
          "Four clearly even marks without a model.",
        ),
        criterion(
          "performs-beat",
          "Performs the beat (pats, taps, rocks, or plays) in time with the marks",
          "Does not perform, or performs with no steady pulse.",
          "Keeps a steady pulse for two beats, or with a guiding light or hand.",
          "Keeps a steady pulse for all four beats on their own.",
        ),
      ),
      adaptations: {
        functioningLevels: levels(LEVELS_ALL),
        variants: {
          LOW_VERBAL: {
            prompt: "Draw four hearts, same space between. Then pat each one.",
            responseMode: "drawing",
            supports: ["four-box drawing guide", "heart stamp tool"],
          },
          NON_VERBAL: {
            prompt: "Place four heart stickers on the beat strip, evenly apart, then tap each one along with the glow.",
            responseMode: "manipulation",
            supports: ["heart sticker palette", "evenly marked beat strip"],
          },
          PRE_SYMBOLIC: {
            prompt:
              "Facilitator: play eight steady beats on a drum or with a song. Record whether the learner pats, rocks, or plays a shaker in time for several beats in a row on the observation checklist.",
            responseMode: "gesture",
            supports: ["steady drum or song", "beat-synchrony observation checklist"],
          },
        },
      },
    },
    {
      id: "draft-music-k-tempo-guided-01",
      title: "Racing-car music: fast or slow?",
      skillId: "ncas.music.k2.respond.fast_slow",
      type: "multiple_choice",
      phase: "guided_practice",
      prompt:
        "Let's listen together. This song goes zoom, zoom, zoom, like a racing car on a track, and our feet want to run. Is the music fast or slow?",
      difficulty: "intro",
      assetRefs: ["img-fast-slow"],
      choices: [
        { id: "fast", label: "Fast, like the zooming rabbit", correct: true },
        { id: "slow", label: "Slow, like the sliding snail", correct: false },
      ],
      adaptations: {
        functioningLevels: levels(LEVELS_ALL),
        variants: {
          LOW_VERBAL: {
            prompt: "Zoom music. Tap rabbit for fast or snail for slow.",
            responseMode: "pointing",
            supports: ["rabbit and snail picture choices", "music replays on request"],
          },
          NON_VERBAL: {
            prompt: "Listen, then tap the animal that moves like this music.",
            responseMode: "selection",
            supports: ["animal picture choices", "music replays on request"],
          },
          PRE_SYMBOLIC: {
            prompt:
              "Facilitator: play a fast song while bouncing or rocking the learner quickly, then a slow song while rocking slowly. Repeat each and observe whether the learner's own movement speeds up or slows down with the music.",
            responseMode: "gesture",
            supports: ["contrasting fast and slow songs", "co-movement observation"],
          },
        },
      },
    },
    {
      id: "draft-music-k-tempo-trans-01",
      title: "Music for the puppet show",
      skillId: "ncas.music.k2.respond.fast_slow",
      type: "multiple_choice",
      phase: "transfer",
      prompt:
        "New job: you are choosing the music for a puppet show! The turtle puppet is walking home very slowly and quietly at night while the other puppets sleep. Which music fits the turtle?",
      difficulty: "stretch",
      tags: ["context:puppet-show"],
      choices: [
        { id: "slow-quiet", label: "Slow and quiet music", correct: true },
        { id: "fast-loud", label: "Fast and loud music", correct: false },
        { id: "fast-quiet", label: "Fast but quiet music", correct: false },
      ],
      adaptations: {
        functioningLevels: levels(LEVELS_ALL),
        variants: {
          LOW_VERBAL: {
            prompt: "Slow, quiet turtle. Tap the music that fits.",
            responseMode: "pointing",
            supports: ["each choice plays a short music clip", "snail and small-wave icons"],
          },
          NON_VERBAL: {
            prompt: "Tap the picture pair that fits the turtle: snail plus small wave.",
            responseMode: "selection",
            supports: ["symbol pairs replace words", "music clips play on touch"],
          },
          PRE_SYMBOLIC: {
            prompt:
              "Facilitator: put on a short puppet show. While the turtle puppet walks, guide the learner to shake a soft shaker slowly and gently; when a rabbit puppet races, shake fast. Observe whether the learner changes speed with the puppet.",
            responseMode: "manipulation",
            supports: ["turtle and rabbit puppets", "soft shaker"],
          },
        },
      },
    },
    {
      id: "draft-music-k-tempo-summ-01",
      title: "Draw fast music and slow music",
      skillId: "ncas.music.k2.respond.fast_slow",
      type: "draw",
      phase: "summative",
      freeForm: true,
      prompt:
        "Listen to two short songs. Draw a picture for the FAST song and a picture for the SLOW song — anything that moves the way each song sounds.",
      difficulty: "core",
      rubric: rubric(
        criterion(
          "tempo-match",
          "Matches each drawing to the tempo of its song",
          "Drawings do not match either tempo.",
          "One drawing matches its tempo, or both after a replay and hint.",
          "Both drawings clearly match their song's tempo.",
        ),
        criterion(
          "explains",
          "Shows or tells why each picture fits (follow-up turn: say, point, or move like the picture)",
          "Gives no reason.",
          "Gives a reason for one picture with prompting.",
          "Explains or shows how each picture moves like its song.",
        ),
      ),
      adaptations: {
        functioningLevels: levels(LEVELS_ALL),
        variants: {
          LOW_VERBAL: {
            prompt: "Fast song: draw. Slow song: draw.",
            responseMode: "drawing",
            supports: ["two-box drawing template", "songs replay on request"],
          },
          NON_VERBAL: {
            prompt: "Drag a fast-mover sticker into the fast box and a slow-mover sticker into the slow box.",
            responseMode: "manipulation",
            supports: ["animal and vehicle sticker palette", "songs replay on request"],
          },
          PRE_SYMBOLIC: {
            prompt:
              "Facilitator: play a fast song and a slow song in turn; for each, offer a toy rabbit and a toy snail. Record which toy the learner reaches for during each song across several trials.",
            responseMode: "manipulation",
            supports: ["toy rabbit and toy snail", "reach-choice observation record"],
          },
        },
      },
    },
  ],
};

/** Cadence supplements (one per pack version). */
export const CADENCE_DRAFT_SUPPLEMENTS: readonly DraftPackSupplement[] = [musicK];
