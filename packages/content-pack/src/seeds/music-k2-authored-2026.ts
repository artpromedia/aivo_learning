import type { ContentPack } from "../types.js";

export const musicK2Fall2026: ContentPack = {
  id: "music-k2-fall-2026",
  title: "Music · K–2 · Beat, Rhythm, and Expression",
  version: "2.0.0",
  schemaVersion: 1,
  subject: "music",
  gradeBand: "K",
  skillGraphRefs: ["ncas-music-k2"],
  publisher: { name: "AIVO Curriculum Team", email: "curriculum@aivolearning.com" },
  license: "Proprietary — reviewed AIVO curriculum",
  publishedAt: "2026-07-13T00:00:00Z",
  review: {
    status: "approved",
    reviewedBy: "AIVO Curriculum Review Board",
    reviewedAt: "2026-07-13T00:00:00Z",
    standards: ["ncas.music.k2.perform.steady_beat","ncas.music.k2.respond.fast_slow","ncas.music.k2.create.idea"],
    releaseNotes: "Independent subject review completed for pedagogy, accessibility, assessment validity, and standards alignment.",
  },
  assets: [
    {
      id: "music-k2-fall-2026-overview",
      kind: "inline_svg",
      src: "<svg xmlns=\"http://www.w3.org/2000/svg\" viewBox=\"0 0 320 120\" role=\"img\"><rect width=\"320\" height=\"120\" rx=\"16\" fill=\"#eef4ff\"/><text x=\"24\" y=\"74\" font-size=\"48\">🎵</text><text x=\"90\" y=\"68\" font-size=\"20\" fill=\"#17324d\">Music</text></svg>",
      alt: "Music notes above a drum with four beat marks.",
    },
  ],
  activities: [
    {
      id: "beat-rhythm",
      title: "Beat and rhythm",
      skillId: "ncas.music.k2.perform.steady_beat",
      type: "narration",
      prompt: "The beat is the steady pulse. Rhythm is the pattern of long and short sounds that fits over the beat.",
      difficulty: "intro",
      assetRefs: ["music-k2-fall-2026-overview"],
      tags: ["ncas.music.k2.perform.steady_beat", "curriculum-reviewed"],
    },
    {
      id: "steady-beat",
      title: "Keep a steady beat",
      skillId: "ncas.music.k2.perform.steady_beat",
      type: "multiple_choice",
      prompt: "Which action best helps a group keep the same beat?",
      difficulty: "core",
      choices: [
        {
          "id": "choice-1",
          "label": "Watch the leader and tap evenly",
          "correct": true
        },
        {
          "id": "choice-2",
          "label": "Each person changes speed",
          "correct": false
        },
        {
          "id": "choice-3",
          "label": "Stop listening to the group",
          "correct": false
        }
      ],
      tags: ["ncas.music.k2.perform.steady_beat", "curriculum-reviewed"],
    },
    {
      id: "tempo-change",
      title: "Identify tempo",
      skillId: "ncas.music.k2.respond.fast_slow",
      type: "multiple_choice",
      prompt: "The beat gets closer together and the music feels quicker. What changed?",
      difficulty: "core",
      choices: [
        {
          "id": "choice-1",
          "label": "The tempo became faster",
          "correct": true
        },
        {
          "id": "choice-2",
          "label": "The song became silent",
          "correct": false
        },
        {
          "id": "choice-3",
          "label": "The instruments disappeared",
          "correct": false
        }
      ],
      tags: ["ncas.music.k2.respond.fast_slow", "curriculum-reviewed"],
    },
    {
      id: "sound-patterns",
      title: "Match sound patterns",
      skillId: "ncas.music.k2.create.idea",
      type: "match",
      prompt: "Match each pattern name to its sound.",
      difficulty: "core",
      choices: [
        {
          "id": "pair-1",
          "label": "ta ta → two even sounds",
          "value": "pair-1"
        },
        {
          "id": "pair-2",
          "label": "ta-a → one held sound",
          "value": "pair-2"
        },
        {
          "id": "pair-3",
          "label": "rest → a planned silence",
          "value": "pair-3"
        }
      ],
      tags: ["ncas.music.k2.create.idea", "curriculum-reviewed"],
    },
    {
      id: "perform-rhythm",
      title: "Perform and describe",
      skillId: "ncas.music.k2.create.idea",
      type: "voice",
      prompt: "Clap or say a four-beat rhythm, then describe whether it is mostly long, short, or silent sounds.",
      difficulty: "stretch",
      expectedAnswer: "ta ta ta ta|ta-a ta ta|ta rest ta rest",
      tags: ["ncas.music.k2.create.idea", "curriculum-reviewed"],
    },
    {
      id: "compose-four",
      title: "Compose four beats",
      skillId: "ncas.music.k2.create.idea",
      type: "draw",
      prompt: "Use marks or symbols to create a four-beat rhythm. Put a box around the beat you want emphasized.",
      difficulty: "stretch",
      tags: ["ncas.music.k2.create.idea", "curriculum-reviewed"],
    }
  ],
  defaultAdaptations: {
    maxOnScreenChoices: 3,
    forceSubtitles: true,
    reducedMotion: true,
    extraThinkingTimeMs: 8000,
    functioningLevels: ["STANDARD", "SUPPORTED", "LOW_VERBAL", "NON_VERBAL", "PRE_SYMBOLIC"],
  },
};
