/**
 * Cadence (Music studio) lesson templates.
 *
 * "Copy the beat" is authored to the Music-studio shell archetype
 * (`specs/02-TUTOR-SHELLS.md`): every rhythm travels on a visual channel —
 * written beat words ("ta · ta · TUM") plus 🥁 blocks — never audio-only, and
 * every prompt invites "clap it or say it". The ready-stage warm-up is the
 * design-handoff cadence warm-up (`lesson-data.js` shallowLesson) verbatim.
 */
import type { LessonTemplate } from "../types.js";

export const CADENCE_TEMPLATES: LessonTemplate[] = [
  {
    id: "cadence.copy-the-beat.v1",
    tutorSlug: "cadence",
    version: 1,
    skillCode: "MUS.K2.R1",
    difficultyBand: "on_grade",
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
];
