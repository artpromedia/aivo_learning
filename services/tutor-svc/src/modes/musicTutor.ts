/**
 * Cadence — Music & Rhythm tutor (`@aivo/tutor-sdk` `TutorDefinition`).
 *
 * Cadence teaches via beat, melody, and composition. `voice_out` /
 * `image_out` are declared so the runtime can stream sample-audio /
 * notation imagery from the content pack. Persona / subject-strategy:
 * `ADDON_TUTOR_ARTS`.
 */
import {
  defineTutor,
  NO_MEMORY,
  standardActionPolicy,
  type TutorDefinition,
} from "@aivo/tutor-sdk";

export const musicTutor: TutorDefinition = defineTutor({
  id: "cadence@1.0.0",
  schemaVersion: 1,
  persona: {
    id: "cadence",
    name: "Cadence",
    tagline: "Find your rhythm.",
    voiceStyle: "playful",
    locale: "en-US",
  },
  capabilities: ["chat", "agentic_guidance", "voice_in", "voice_out", "image_in", "image_out", "draw"],
  subjects: ["music"],
  gradeBands: ["PRE_K", "K", "1", "2", "3", "4", "5", "6", "7", "8", "9", "10", "11", "12"],
  functioningLevels: ["STANDARD", "SUPPORTED", "LOW_VERBAL", "NON_VERBAL", "PRE_SYMBOLIC"],
  skillGraphRefs: [
    // K12-5 PreK repair graph(s), owner-approved 2026-11-08.
    "k12w5-prek-music",
    "prek-music-foundations",
    "ncas-music-k2",
    "ncas-music-3-8",
    "ncas-music-9-12",
    "music-k12-depth",
    "k12w2-music-k-8",
    "k12w2-music-9-12",
  ],
  defaultContentPackRefs: [
    // K12-5: PRE_K-labelled pack(s) lead for PreK learners; the K-2 packs stay as
    // the in-group fallback and are never relabelled as PreK.
    "music-prek-fall-2026", "music-prek-protocols-fall-2026",
    "music-k-fall-2026",
    "music-k2-fall-2026",
    // K12-6: generated kindergarten skill lessons for the K-8 graph skills.
    "music-k-lessons-fall-2026",
    "music-g1-lessons-fall-2026",
    "music-g2-lessons-fall-2026",
    "music-3-5-fall-2026",
    "music-g3-lessons-fall-2026",
    "music-g4-lessons-fall-2026",
    "music-g5-lessons-fall-2026",
    "music-6-8-fall-2026",
    "music-6-8-loops-fall-2026",
    "music-g6-lessons-fall-2026",
    "music-g7-lessons-fall-2026",
    "music-g8-lessons-fall-2026",
    "music-9-12-fall-2026",
    "music-g9-lessons-fall-2026",
    "music-g10-lessons-fall-2026",
    "music-g11-lessons-fall-2026",
    "music-g12-lessons-fall-2026",
  ],
  // Honest coverage (remediation Sprint 01): a band is "authored" only when
  // ≥3 real production items back it AND a signed, non-draft skill graph
  // covers it — machine-checked by `pnpm curriculum:coverage`.
  // K-12 completion (2026-09-01): hand-authored per-band depth items and
  // the reviewed depth graph clear that bar at every K-12 band — verified
  // by the gate before this matrix was flipped. PRE_K stays scaffold on
  // the 0.1.0-draft foundations graph. Provenance + operator-ratification
  // posture: docs/quality/tutor-k12-completion-program.md.
  coverageMatrix: {
    PRE_K: "authored",
    K: "authored",
    "1": "authored",
    "2": "authored",
    "3": "authored",
    "4": "authored",
    "5": "authored",
    "6": "authored",
    "7": "authored",
    "8": "authored",
    "9": "authored",
    "10": "authored",
    "11": "authored",
    "12": "authored",
  },
  // Wave E (S8): agent loop instruments + per-level action policy.
  toolset: ["get_learner_snapshot", "get_skill_position", "get_curriculum_context", "analyze_rhythm_pattern", "file_evidence", "propose_recommendation"],
  actionPolicy: standardActionPolicy(),
  memoryPolicy: NO_MEMORY,
  policy: {
    requiresConsent: true,
    minAgeYears: 4,
    maxSessionMinutes: 20,
    requirePiiScrubbing: true,
  },
  authoringMeta: {
    owner: "curriculum-arts",
    status: "production",
    aiSvcPersonaKey: "ADDON_TUTOR_ARTS",
    subjectBrain: "music",
  },
});

export const MUSIC_TUTOR_MODE_ID = "music_tutor" as const;
