/**
 * Music item bank — K-12 depth seed (honest-coverage completion).
 *
 * Hand-authored, band-specific items for Cadence layered over the
 * generated `MUSIC_PRODUCTION_ITEMS` baseline so every K-12 band clears
 * the >=3 authored-items bar of `curriculum-coverage-check`. Items cover
 * rhythm, notation, form, ensemble practice, and analysis. Every stem is
 * fully readable as text (notation described verbally / with rhythm
 * syllables) — no audio playback or image assets required.
 *
 * Skill IDs follow the subject's existing `music.<grade>.<skill>`
 * convention so `gradeBandFromSkillId` attributes each item to the
 * intended band (first dot-separated `K`/`1`-`12` token wins).
 */
import type { Item, ItemVariant } from "./types.js";

const PUBLISHED = "2026-09-01T00:00:00Z";

function v(itemId: string, body: Record<string, unknown>): ItemVariant[] {
  return [
    {
      id: `${itemId}@1.0.0`,
      itemId,
      version: "1.0.0",
      status: "active",
      cohortWeight: 1,
      publishedAt: PUBLISHED,
      body,
      defectCount: 0,
      surfaceType: "choice_grid",
    },
  ];
}

export const MUSIC_DEPTH_ITEMS: readonly Item[] = [
  // ---- K (+1): rhythm — rests as planned silence inside a pattern ----
  {
    id: "music.K.rhythm.quiet-beat",
    skillId: "music.K.rhythm",
    authoringMeta: { source: "AIVO K-12 depth authoring", reviewStatus: "engineering-authored" },
    variants: v("music.K.rhythm.quiet-beat", {
      stem: "In a clap pattern, 'sh' means a quiet beat with no clap. The pattern is: clap, clap, sh, clap. What do you do on the third beat?",
      choices: ["Stay quiet", "Clap two times", "Stomp your feet"],
      correctAnswer: "Stay quiet",
    }),
  },

  // ---- 1 (+1): rhythm syllables (ta / ti-ti) ----
  {
    id: "music.1.rhythm.ta-titi-count",
    skillId: "music.1.rhythm",
    authoringMeta: { source: "AIVO K-12 depth authoring", reviewStatus: "engineering-authored" },
    variants: v("music.1.rhythm.ta-titi-count", {
      stem: "'Ta' is one sound on a beat. 'Ti-ti' is two quick sounds on a beat. How many sounds do you clap for the pattern: ta, ti-ti, ta?",
      choices: ["4", "3", "5"],
      correctAnswer: "4",
    }),
  },

  // ---- 2 (+1): notation — melodic direction on the staff ----
  {
    id: "music.2.notation.steps-higher",
    skillId: "music.2.notation",
    authoringMeta: { source: "AIVO K-12 depth authoring", reviewStatus: "engineering-authored" },
    variants: v("music.2.notation.steps-higher", {
      stem: "On the staff, each note of a song is written one line or space above the note before it. How will the melody sound?",
      choices: [
        "It steps upward, getting higher",
        "It stays on one pitch the whole time",
        "It leaps downward, getting lower",
      ],
      correctAnswer: "It steps upward, getting higher",
    }),
  },

  // ---- 3 (+1): notation — note values in a measure ----
  {
    id: "music.3.notation.half-notes-measure",
    skillId: "music.3.notation",
    authoringMeta: { source: "AIVO K-12 depth authoring", reviewStatus: "engineering-authored" },
    variants: v("music.3.notation.half-notes-measure", {
      stem: "In 4/4 time a half note lasts 2 beats. How many half notes fill one 4-beat measure?",
      choices: ["2", "4", "8"],
      correctAnswer: "2",
    }),
  },

  // ---- 4 (+1): form — ABA ----
  {
    id: "music.4.form.aba-letters",
    skillId: "music.4.form",
    authoringMeta: { source: "AIVO K-12 depth authoring", reviewStatus: "engineering-authored" },
    variants: v("music.4.form.aba-letters", {
      stem: "A piece begins with one section, plays a different middle section, then brings the first section back. Which letters show this form?",
      choices: ["ABA", "AAB", "ABC"],
      correctAnswer: "ABA",
    }),
  },

  // ---- 5 (+1): notation — reading a crescendo marking ----
  {
    id: "music.5.notation.crescendo-wedge",
    skillId: "music.5.notation",
    authoringMeta: { source: "AIVO K-12 depth authoring", reviewStatus: "engineering-authored" },
    variants: v("music.5.notation.crescendo-wedge", {
      stem: "In the printed part, a long wedge that opens toward the right stretches under four measures. What should the players do there?",
      choices: [
        "Gradually get louder",
        "Suddenly get softer",
        "Gradually speed up",
        "Stop playing until the wedge ends",
      ],
      correctAnswer: "Gradually get louder",
    }),
  },

  // ---- 6 (+1): rhythm — meaning of a time signature ----
  {
    id: "music.6.rhythm.three-four-top",
    skillId: "music.6.rhythm",
    authoringMeta: { source: "AIVO K-12 depth authoring", reviewStatus: "engineering-authored" },
    variants: v("music.6.rhythm.three-four-top", {
      stem: "A piece is written in 3/4 time. What does the top number 3 tell a performer?",
      choices: [
        "There are three beats in each measure",
        "Every quarter note lasts three beats",
        "The piece has exactly three sections",
        "Only three instruments may play",
      ],
      correctAnswer: "There are three beats in each measure",
    }),
  },

  // ---- 7 (+2): notation — completing a measure; ensemble — balance ----
  {
    id: "music.7.notation.complete-measure",
    skillId: "music.7.notation",
    authoringMeta: { source: "AIVO K-12 depth authoring", reviewStatus: "engineering-authored" },
    variants: v("music.7.notation.complete-measure", {
      stem: "In 4/4 time, a measure begins with a dotted half note (3 beats). Which single note completes the measure?",
      choices: ["A quarter note", "A half note", "A whole note", "An eighth note"],
      correctAnswer: "A quarter note",
    }),
  },
  {
    id: "music.7.ensemble.melody-balance",
    skillId: "music.7.ensemble",
    authoringMeta: { source: "AIVO K-12 depth authoring", reviewStatus: "engineering-authored" },
    variants: v("music.7.ensemble.melody-balance", {
      stem: "In rehearsal, the clarinets carry the melody but the accompaniment is covering them. What should the accompanying players do?",
      choices: [
        "Play softer so the melody can be heard",
        "Play louder to match the melody",
        "Drop out for the rest of the piece",
        "Rush ahead of the conductor's beat",
      ],
      correctAnswer: "Play softer so the melody can be heard",
    }),
  },

  // ---- 8 (+2): form — theme and variations; analysis — natural minor ----
  {
    id: "music.8.form.theme-variations",
    skillId: "music.8.form",
    authoringMeta: { source: "AIVO K-12 depth authoring", reviewStatus: "engineering-authored" },
    variants: v("music.8.form.theme-variations", {
      stem: "A composition states a melody, then repeats it several times, changing the rhythm, harmony, or ornamentation with each repetition. What is this form called?",
      choices: ["Theme and variations", "Rondo", "Binary form", "Fugue"],
      correctAnswer: "Theme and variations",
    }),
  },
  {
    id: "music.8.analysis.natural-minor",
    skillId: "music.8.analysis",
    authoringMeta: { source: "AIVO K-12 depth authoring", reviewStatus: "engineering-authored" },
    variants: v("music.8.analysis.natural-minor", {
      stem: "Compared with a major scale built on the same tonic, which scale degrees does the natural minor scale lower?",
      choices: ["The 3rd, 6th, and 7th", "The 1st and 5th", "The 2nd and 4th", "Only the 7th"],
      correctAnswer: "The 3rd, 6th, and 7th",
    }),
  },

  // ---- 9 (+2): analysis — intervals; rhythm — compound meter ----
  {
    id: "music.9.analysis.c-to-g-interval",
    skillId: "music.9.analysis",
    authoringMeta: { source: "AIVO K-12 depth authoring", reviewStatus: "engineering-authored" },
    variants: v("music.9.analysis.c-to-g-interval", {
      stem: "What is the interval from C up to the G above it?",
      choices: ["A perfect fifth", "A major third", "A perfect fourth", "A major sixth"],
      correctAnswer: "A perfect fifth",
    }),
  },
  {
    id: "music.9.rhythm.six-eight-grouping",
    skillId: "music.9.rhythm",
    authoringMeta: { source: "AIVO K-12 depth authoring", reviewStatus: "engineering-authored" },
    variants: v("music.9.rhythm.six-eight-grouping", {
      stem: "6/8 time is usually felt in two large beats per measure. How many eighth notes group into each of those large beats?",
      choices: ["Three", "Two", "Four", "Six"],
      correctAnswer: "Three",
    }),
  },

  // ---- 10 (+2): analysis — triad quality; form — sonata form ----
  {
    id: "music.10.analysis.g-triad-quality",
    skillId: "music.10.analysis",
    authoringMeta: { source: "AIVO K-12 depth authoring", reviewStatus: "engineering-authored" },
    variants: v("music.10.analysis.g-triad-quality", {
      stem: "A triad is built from the notes G, B, and D. What is its quality?",
      choices: ["Major", "Minor", "Diminished", "Augmented"],
      correctAnswer: "Major",
    }),
  },
  {
    id: "music.10.form.sonata-recap",
    skillId: "music.10.form",
    authoringMeta: { source: "AIVO K-12 depth authoring", reviewStatus: "engineering-authored" },
    variants: v("music.10.form.sonata-recap", {
      stem: "In sonata form, which section restates the exposition's themes in the tonic key?",
      choices: ["The recapitulation", "The development", "The coda", "The introduction"],
      correctAnswer: "The recapitulation",
    }),
  },

  // ---- 11 (+2): analysis — cadences; ensemble — transposing instruments ----
  {
    id: "music.11.analysis.v-i-cadence",
    skillId: "music.11.analysis",
    authoringMeta: { source: "AIVO K-12 depth authoring", reviewStatus: "engineering-authored" },
    variants: v("music.11.analysis.v-i-cadence", {
      stem: "A phrase closes with a dominant chord (V) resolving to the tonic chord (I). Which cadence is this?",
      choices: ["An authentic cadence", "A plagal cadence", "A half cadence", "A deceptive cadence"],
      correctAnswer: "An authentic cadence",
    }),
  },
  {
    id: "music.11.ensemble.clarinet-transposition",
    skillId: "music.11.ensemble",
    authoringMeta: { source: "AIVO K-12 depth authoring", reviewStatus: "engineering-authored" },
    variants: v("music.11.ensemble.clarinet-transposition", {
      stem: "A B-flat clarinet sounds a major second lower than written. To sound a concert C, which written note must the clarinetist read?",
      choices: ["D", "B-flat", "C", "E-flat"],
      correctAnswer: "D",
    }),
  },

  // ---- 12 (+2): analysis — modulation; form — fugue vocabulary ----
  {
    id: "music.12.analysis.dominant-modulation",
    skillId: "music.12.analysis",
    authoringMeta: { source: "AIVO K-12 depth authoring", reviewStatus: "engineering-authored" },
    variants: v("music.12.analysis.dominant-modulation", {
      stem: "A chorale in C major introduces recurring F-sharps, and G major chords begin to function as the point of rest. What has occurred?",
      choices: [
        "A modulation to the dominant key",
        "A modulation to the subdominant key",
        "A change from duple to triple meter",
        "A deceptive cadence within C major",
      ],
      correctAnswer: "A modulation to the dominant key",
    }),
  },
  {
    id: "music.12.form.fugue-subject",
    skillId: "music.12.form",
    authoringMeta: { source: "AIVO K-12 depth authoring", reviewStatus: "engineering-authored" },
    variants: v("music.12.form.fugue-subject", {
      stem: "In a fugue, the opening melodic idea is stated alone and then imitated by each entering voice in turn. What is this idea called?",
      choices: ["The subject", "The countersubject", "The episode", "The stretto"],
      correctAnswer: "The subject",
    }),
  },
];
