/**
 * Cadence (Music studio) lesson templates.
 *
 * "Copy the beat" is authored to the Music-studio shell archetype
 * (`specs/02-TUTOR-SHELLS.md`): every rhythm travels on a visual channel —
 * written beat words ("ta · ta · TUM") plus 🥁 blocks — never audio-only, and
 * every prompt invites "clap it or say it". The ready-stage warm-up is the
 * design-handoff cadence warm-up (`lesson-data.js` shallowLesson) verbatim.
 *
 * "The eight-count beat" (Phase 5) is the W2 §5.9 workbench lesson, built
 * over the EXISTING RhythmPads renderer (pads/echo scenes). What RhythmPads
 * can express of §5.9 ships: the two design instruments (🥁 drum, 👏 clap),
 * the design's default pattern (drum on counts 1 & 5, clap on 3 & 7) as a
 * hear-then-echo model ("Listen & repeat"), and genuinely sound-optional
 * play (the pads light as the beat plays). What it CANNOT express is
 * deliberately absent, never faked: the 2×8 toggle-cell sequencer grid,
 * play/pause transport, a visual-only mode toggle, and the caption strip —
 * so the design's "Sound is captioned" line does NOT ship (no captions
 * render on this path; PlaybackNonAudioTwin is not wired into RhythmPads).
 */
import { getSeedScene } from "@aivo/content-pack/scenes";
import type { SceneSpec } from "@aivo/content-pack/scene-spec";
import type { LessonTemplate } from "../types.js";

/** A vetted seed, or a loud failure at import time (nova-band pattern). */
function workbenchScene(sceneId: string): SceneSpec {
  const scene = getSeedScene(sceneId);
  if (!scene) throw new Error(`cadence: seed scene "${sceneId}" is missing from the content pack`);
  return scene;
}

const EIGHT_COUNT_ECHO = workbenchScene("cadence-eight-count-echo");

export const CADENCE_TEMPLATES: LessonTemplate[] = [
  {
    id: "cadence.copy-the-beat.v1",
    tutorSlug: "cadence",
    version: 1,
    skillCode: "MUS.K2.R1",
    graphSkillIds: ["ncas.music.k2.perform.echo", "prek.music.keep-beat"],
    difficultyBand: "on_grade",
    gradeBand: "K-2",
    lesson: {
      title: "Copy the beat",
      objective: "Read a beat pattern of short and long beats, then copy and build it.",
      why: "If you can clap, you can make music — beats are hiding in your name, your steps, everywhere.",
      already: ["Clapping your hands", "Saying short words and looong words"],
      byEnd: "You’ll read a beat pattern, clap it or say it, and build one yourself.",
      skillCode: "MUS.K2.R1 — Copy and build beat patterns",
      steps: [
        { id: "c1", stage: "ready", kind: "welcome", prompt: "", hints: [] },
        {
          id: "c2", stage: "ready", kind: "checkin",
          prompt: "Quick check-in first. How does making music feel today?",
          simplePrompt: "How does music feel today?",
          choices: [{ t: "Ready to clap", e: "👏" }, { t: "A little shy", e: "🙂" }, { t: "Not sure yet", e: "😌" }],
          hints: [],
          brainWhy: "A tiny check-in helps me pick the right first beat for you.",
        },
        {
          id: "c3", stage: "ready", kind: "mcq",
          prompt: "Warm-up: Listen in your head: 🥁 ta-ta-TUM. Which pattern matches?",
          simplePrompt: "ta-ta-TUM. Clap it or say it. Which pattern matches?",
          visual: { type: "scene", emoji: "🥁", caption: "ta · ta · TUM — clap it or say it" },
          choices: [{ t: "short-short-LONG", e: "🎵", correct: true }, { t: "LONG-short-short", e: "🎶" }, { t: "all the same", e: "➖" }],
          reduced: [0, 1],
          hints: ["TUM is the big one — where does it land?"],
          anotherWay: "Clap it: ta(short) ta(short) TUM(long). The big beat lands last.",
          feedbackRight: "You’ve got the beat — short, short, LONG!",
          masteryDelta: 10,
          brainWhy: "Warm-ups start from something you’ve seen before.",
        },
        {
          id: "c4", stage: "learn", kind: "teach",
          title: "Short beats, long beats",
          prompt: "Here’s the big idea for today.",
          vocab: ["beat — one clap or tap", "pattern — beats in an order that repeats"],
          chunks: [
            "Music is made of beats. Clap your hands once — that’s a beat!",
            "Some beats are short — ta. Some beats are long — TUM. Short beats get a quick clap; the long beat gets one big, slow clap.",
            "Beats line up in patterns, and patterns repeat: ta · ta · TUM, ta · ta · TUM. Once you can read the pattern, you can clap it forever!",
          ],
          visual: { type: "scene", emoji: "🥁", caption: "ta · ta · TUM — short, short, LONG" },
          readAloud:
            "Music is made of beats. Some beats are short — ta. Some beats are long — TUM. Beats line up in patterns that repeat: ta, ta, TUM. You can clap every pattern, or just say it.",
          hints: [],
          brainWhy: "Every beat shows up as words and blocks you can see — clapping is one way, saying it works too.",
        },
        {
          id: "c5", stage: "guided", kind: "guided",
          prompt:
            "Let’s match one together. I’ll write my clap in beat words: 🥁 TUM · ta · ta. The big beat comes FIRST this time. Clap it or say it with me — then pick the pattern that matches.",
          simplePrompt: "TUM · ta · ta. Clap it or say it. Which pattern is it?",
          visual: { type: "scene", emoji: "🥁", caption: "TUM · ta · ta — the big beat comes first" },
          choices: [{ t: "LONG-short-short", e: "🥁", correct: true }, { t: "short-short-LONG", e: "🎵" }, { t: "all the same", e: "➖" }],
          reduced: [0, 1],
          hints: ["Find TUM in the beat words. Is it first or last this time?", "Say it slowly: TUM (long)… ta (short)… ta (short)."],
          anotherWay: "Point at each beat word as you say it: TUM is written first, so the LONG beat leads. LONG-short-short.",
          feedbackRight: "Yes! The big beat led the way — LONG-short-short.",
          masteryDelta: 8,
          brainWhy: "We match one together before you build your own. That’s the plan every time.",
        },
        {
          id: "c6", stage: "practice", kind: "order",
          prompt: "Builder time! Make short-short-LONG out of beat blocks. Tap the blocks in order — then clap it or say it.",
          simplePrompt: "Tap the blocks in order: ta, ta, TUM.",
          items: [{ t: "TUM — the LONG beat", e: "🥁" }, { t: "ta — short beat one", e: "🎵" }, { t: "ta — short beat two", e: "🎵" }],
          answer: [1, 2, 0],
          hints: ["In short-short-LONG, where does the big TUM land?", "Two quick beats first, then the big one: ta, ta… TUM!"],
          anotherWay: "Read the pattern name like a recipe: short is ta, LONG is TUM. So the blocks go ta, ta, TUM.",
          feedbackRight: "You built it! Read your blocks and clap it or say it: ta · ta · TUM.",
          runLine: "🎵 ta · 🎵 ta · 🥁 TUM",
          masteryDelta: 14,
          brainWhy: "Building the beat with blocks lets your eyes and hands team up.",
        },
        {
          id: "c7", stage: "practice", kind: "mcq",
          prompt: "Words have beats too! Look at 🦘 kan · ga · ROO — clap it or say it. Which pattern matches?",
          simplePrompt: "kan · ga · ROO. Clap it or say it. Which pattern matches?",
          visual: { type: "scene", emoji: "🦘", caption: "kan · ga · ROO — clap it or say it" },
          choices: [{ t: "short-short-LONG", e: "🎵", correct: true }, { t: "LONG-short-short", e: "🥁" }, { t: "all the same", e: "➖" }],
          reduced: [0, 1],
          hints: ["Which part of kan · ga · ROO is written big?", "kan (short) · ga (short) · ROO (long) — the big one lands last."],
          anotherWay: "kan · ga · ROO claps just like ta · ta · TUM. Same pattern, new sounds!",
          feedbackRight: "Yes! kan-ga-ROO = ta · ta · TUM. Beat patterns hide inside words everywhere.",
          masteryDelta: 10,
          brainWhy: "You just found today’s pattern inside a word — that’s how musicians see the world.",
        },
        {
          id: "c8", stage: "show", kind: "mcq",
          prompt: "Show what you know: here’s a brand-new pattern in beat words — 🥁 ta · TUM · ta. Clap it or say it. Which name matches?",
          simplePrompt: "ta · TUM · ta. Which pattern is it?",
          visual: { type: "scene", emoji: "🥁", caption: "ta · TUM · ta — where is the big beat?" },
          noHintPenalty: true,
          choices: [{ t: "short-LONG-short", e: "🎵", correct: true }, { t: "LONG-short-short", e: "🥁" }, { t: "short-short-LONG", e: "🎶" }],
          reduced: [0, 1],
          hints: ["Find TUM in the beat words — is it first, middle, or last?"],
          anotherWay: "Point at each beat word as you say it: ta (short), TUM (LONG), ta (short). The big beat sits in the middle.",
          feedbackRight: "Strong! You read a brand-new pattern all by yourself.",
          masteryDelta: 12,
          isCheck: true,
        },
        {
          id: "c9", stage: "reflect", kind: "reflect",
          prompt: "What helped you most today?",
          choices: [
            { t: "Clapping the patterns", e: "👏" },
            { t: "Seeing beats as blocks", e: "🧱" },
            { t: "The hints", e: "💡" },
            { t: "Saying ta and TUM out loud", e: "🗣️" },
          ],
          reduced: [0, 1],
          hints: [],
        },
        {
          id: "c10", stage: "reflect", kind: "exit",
          prompt: "Exit ticket: in ta · ta · TUM, which beat is the LONG one?",
          simplePrompt: "ta · ta · TUM — which beat is long?",
          choices: [{ t: "TUM — the last beat", e: "🥁", correct: true }, { t: "ta — the first beat", e: "🎵" }],
          reduced: [0, 1],
          hints: ["TUM is the beat that gets the big, slow clap."],
          anotherWay: "Say it one more time: ta (short), ta (short), TUM (looong). The long beat lands last.",
          feedbackRight: "Exit ticket: perfect. If you can clap, you can make music — see you next time, music maker!",
          masteryDelta: 6,
        },
      ],
      nextUp: "Make your own four-beat pattern",
      homeworkTie: null,
    },
  },
  {
    id: "cadence.eight-count-beat.v1",
    tutorSlug: "cadence",
    version: 1,
    skillCode: "MUS.2.R2",
    graphSkillIds: ["ncas.music.depth.2.improvise-patterns"],
    difficultyBand: "on_grade",
    gradeBand: "2",
    lesson: {
      title: "The eight-count beat",
      objective: "Read an 8-count beat for drum and clap, then play it back.",
      why: "Real songs are built on 8 counts — once you can feel them, every beat has a home.",
      already: ["Clapping a steady beat", "Counting to 8"],
      byEnd: "You’ll hear an 8-count beat, read it in beat words, and play it back on the pads.",
      skillCode: "MUS.2.R2 — Eight-count beat patterns",
      steps: [
        { id: "ec1", stage: "ready", kind: "welcome", prompt: "", hints: [] },
        {
          id: "ec2", stage: "ready", kind: "checkin",
          prompt: "Quick check-in first: how do your hands feel about drumming today?",
          simplePrompt: "How does drumming feel today?",
          choices: [{ t: "Ready to drum", e: "🥁" }, { t: "Warming up", e: "🙂" }, { t: "Just listening today", e: "😌" }],
          hints: [],
          brainWhy: "A tiny check-in helps me pick the right first beat for you.",
        },
        {
          id: "ec3", stage: "ready", kind: "mcq",
          prompt: "Warm-up: today's beat has 8 counts — 1 2 3 4 5 6 7 8. Which count comes right after 4?",
          simplePrompt: "Count: 1 2 3 4… what comes next?",
          choices: [{ t: "5", e: "🖐️", correct: true }, { t: "8", e: "🎱" }, { t: "1", e: "☝️" }],
          reduced: [0, 1],
          hints: ["Count on your fingers: 1, 2, 3, 4…"],
          anotherWay: "Say the counts out loud and hold up a finger for each. After four fingers comes the fifth.",
          feedbackRight: "Five! Counting the beat is a musician’s secret.",
          masteryDelta: 10,
          brainWhy: "Warm-ups start from something you’ve seen before.",
        },
        {
          id: "ec4", stage: "learn", kind: "teach",
          title: "Two instruments, eight counts",
          prompt: "Here’s the big idea for today.",
          vocab: ["count — one steady step of the beat", "rest — a silent count"],
          chunks: [
            "Today’s beat has 8 counts. Count them at one steady speed: 1 2 3 4 5 6 7 8.",
            "Two instruments share the counts. The 🥁 drum goes BOOM on counts 1 and 5. The 👏 clap lands on counts 3 and 7.",
            "The other counts rest — silent counts are part of the pattern too. Put it together and the beat says: boom · clap · boom · clap. On the pads, every beat lights up as it plays — so you can play with the sound on or off.",
          ],
          visual: { type: "scene", emoji: "🥁", caption: "1 boom · 3 clap · 5 boom · 7 clap — the rests keep the space" },
          readAloud:
            "Today's beat has eight counts. The drum goes boom on counts one and five. The clap lands on counts three and seven. The other counts rest. Together the beat says boom, clap, boom, clap.",
          hints: [],
          brainWhy: "Every beat shows up as lights and beat words you can see — sound is one way in, never the only way.",
        },
        {
          id: "ec5", stage: "guided", kind: "guided",
          prompt:
            "Let’s read the pattern together. I’ll say it with the counts: boom (1) … clap (3) … boom (5) … clap (7). Which instrument starts the beat?",
          simplePrompt: "boom · clap · boom · clap — who starts?",
          visual: { type: "scene", emoji: "🎵", caption: "boom (1) · clap (3) · boom (5) · clap (7)" },
          choices: [
            { t: "The drum — boom on count 1", e: "🥁", correct: true },
            { t: "The clap — on count 1", e: "👏" },
            { t: "Nobody — count 1 is a rest", e: "➖" },
          ],
          reduced: [0, 1],
          hints: ["Start simple: the drum is on counts 1 and 5.", "Count 1 is the very first count — which instrument owns 1 and 5?"],
          anotherWay: "Try putting one drum on count 1 so the beat has a home — that’s exactly why the drum leads.",
          feedbackRight: "Yes — the drum leads on count 1, and the whole beat has a home.",
          masteryDelta: 8,
          brainWhy: "We read one together before you play. That’s the plan every time.",
        },
        {
          id: "ec6", stage: "practice", kind: "pads",
          prompt: "Your turn on the pads! Hear my 8-count beat, then play it back: boom · clap · boom · clap.",
          simplePrompt: "Hear the beat, then copy it on the pads.",
          scene: EIGHT_COUNT_ECHO,
          hints: [],
          feedbackRight: "Your pattern kept a steady 8 counts. That's rhythm!",
          masteryDelta: 12,
          brainWhy: "Hearing it, seeing the pads light, then playing it back — that’s how beats move into your hands.",
        },
        {
          id: "ec7", stage: "practice", kind: "mcq",
          prompt: "Read this half of the beat in beat words: boom · rest · clap · rest. Which counts make a sound?",
          simplePrompt: "boom · rest · clap · rest — which counts sound?",
          visual: { type: "scene", emoji: "👏", caption: "boom · rest · clap · rest" },
          choices: [{ t: "Counts 1 and 3", e: "🎵", correct: true }, { t: "Counts 2 and 4", e: "🎶" }, { t: "All four counts", e: "➖" }],
          reduced: [0, 1],
          hints: ["boom and clap make sound. rest is silent."],
          anotherWay: "Point at each beat word as you count: boom lands on 1, rest on 2, clap on 3, rest on 4.",
          feedbackRight: "Right — the sounds land on 1 and 3, and the rests keep the space between them.",
          masteryDelta: 10,
          brainWhy: "Reading rests is the sneaky half of reading rhythm.",
        },
        {
          id: "ec8", stage: "show", kind: "mcq",
          prompt: "Show what you know: in today’s 8-count beat, where does the drum BOOM?",
          simplePrompt: "Where does the drum boom?",
          noHintPenalty: true,
          choices: [{ t: "Counts 1 and 5", e: "🥁", correct: true }, { t: "Counts 3 and 7", e: "👏" }, { t: "Every count", e: "➖" }],
          reduced: [0, 1],
          hints: ["The clap owns counts 3 and 7 — the drum owns the other two sounding counts."],
          anotherWay: "Worked example: heartbeat rhythm = boom on 1, boom on 3. Our beat spreads out more — boom on 1 and 5.",
          feedbackRight: "Boom on 1 and 5 — you read the whole pattern like a drummer.",
          masteryDelta: 12,
          isCheck: true,
        },
        {
          id: "ec9", stage: "reflect", kind: "reflect",
          prompt: "What helped you most today?",
          choices: [
            { t: "Hearing the beat first", e: "🎧" },
            { t: "Watching the pads light up", e: "✨" },
            { t: "Counting to 8", e: "🔢" },
            { t: "Playing it back myself", e: "🥁" },
          ],
          reduced: [0, 1],
          hints: [],
        },
        {
          id: "ec10", stage: "reflect", kind: "exit",
          prompt: "Exit ticket: how many counts does today’s beat have?",
          simplePrompt: "How many counts in the beat?",
          choices: [{ t: "8 counts", e: "🥁", correct: true }, { t: "3 counts", e: "🎵" }],
          reduced: [0, 1],
          hints: ["Count the beat one more time: 1 2 3 4 5 6 7 8."],
          anotherWay: "The drum takes 1 and 5, the clap takes 3 and 7, and the rests fill the space — eight counts in all.",
          feedbackRight: "Eight counts, steady as a heartbeat. See you next time, music maker!",
          masteryDelta: 6,
        },
      ],
      nextUp: "Make your own 8-count pattern",
      homeworkTie: null,
    },
  },
];
