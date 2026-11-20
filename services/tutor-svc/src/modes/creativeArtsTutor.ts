/**
 * Muse — Creative Arts & Expression tutor (`@aivo/tutor-sdk`
 * `TutorDefinition`).
 *
 * Muse inspires writing, storytelling, and portfolio building. Image-
 * out is declared so the runtime can stream cover art / illustrations
 * from the content pack. Persona / subject-strategy:
 * `ADDON_TUTOR_CREATIVE_WRITING`.
 */
import {
  defineTutor,
  NO_MEMORY,
  standardActionPolicy,
  type TutorDefinition,
} from "@aivo/tutor-sdk";

export const creativeArtsTutor: TutorDefinition = defineTutor({
  id: "muse@1.0.0",
  schemaVersion: 1,
  persona: {
    id: "muse",
    name: "Muse",
    tagline: "Your voice, your story.",
    voiceStyle: "warm",
    locale: "en-US",
  },
  capabilities: ["chat", "agentic_guidance", "voice_in", "voice_out", "image_in", "image_out", "draw"],
  subjects: ["creative_arts"],
  gradeBands: ["PRE_K", "K", "1", "2", "3", "4", "5", "6", "7", "8", "9", "10", "11", "12"],
  functioningLevels: ["STANDARD", "SUPPORTED", "LOW_VERBAL", "NON_VERBAL", "PRE_SYMBOLIC"],
  skillGraphRefs: [
    // K12-6: the reviewed K-8 graph the kindergarten skill lessons teach.
    "k12w2-art-k-8",
    // K12-8: the reviewed 9-12 graph the high-school depth loops teach.
    "k12w2-art-9-12",
    // K12-5 PreK repair graph(s), owner-approved 2026-11-08.
    "k12w5-prek-art",
    "prek-creative-arts-foundations",
    "ncas-creative-arts-k2",
    "ncas-creative-arts-3-12",
    "creative-arts-k12-depth",
  ],
  defaultContentPackRefs: [
    // K12-5: PRE_K-labelled pack(s) lead for PreK learners; the K-2 packs stay as
    // the in-group fallback and are never relabelled as PreK.
    "creative-arts-prek-fall-2026", "creative-arts-prek-protocols-fall-2026",
    "creative-arts-k-fall-2026",
    "creative-arts-k2-fall-2026",
    // K12-6: generated kindergarten skill lessons for the K-8 graph skills.
    "creative-arts-k-lessons-fall-2026",
    "creative-arts-g1-lessons-fall-2026",
    "creative-arts-g2-lessons-fall-2026",
    "creative-arts-3-5-fall-2026",
    "creative-arts-3-5-depth-fall-2026",
    "creative-arts-g3-lessons-fall-2026",
    "creative-arts-g4-lessons-fall-2026",
    "creative-arts-g5-lessons-fall-2026",
    "creative-arts-6-8-fall-2026",
    "creative-arts-6-8-loops-fall-2026",
    "creative-arts-g6-lessons-fall-2026",
    "creative-arts-g7-lessons-fall-2026",
    "creative-arts-g8-lessons-fall-2026",
    "creative-arts-9-12-fall-2026",
    "creative-arts-9-12-depth-fall-2026",
    "creative-arts-g9-lessons-fall-2026",
    "creative-arts-g10-lessons-fall-2026",
    "creative-arts-g11-lessons-fall-2026",
    "creative-arts-g12-lessons-fall-2026",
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
  toolset: ["get_learner_snapshot", "get_skill_position", "get_curriculum_context", "critique_artwork_composition", "file_evidence", "propose_recommendation"],
  actionPolicy: standardActionPolicy(),
  memoryPolicy: NO_MEMORY,
  policy: {
    requiresConsent: true,
    minAgeYears: 5,
    maxSessionMinutes: 25,
    requirePiiScrubbing: true,
  },
  authoringMeta: {
    owner: "curriculum-creative-arts",
    status: "production",
    aiSvcPersonaKey: "ADDON_TUTOR_CREATIVE_WRITING",
    subjectBrain: "creative_arts",
  },
});

export const CREATIVE_ARTS_TUTOR_MODE_ID = "creative_arts_tutor" as const;
