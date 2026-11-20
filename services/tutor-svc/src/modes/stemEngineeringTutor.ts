/**
 * Forge — STEM & Engineering Design tutor (`@aivo/tutor-sdk`
 * `TutorDefinition`).
 *
 * Forge runs the engineering-design loop (Ask → Imagine → Plan →
 * Create → Test → Improve). `manipulatives` is declared because Forge
 * leans heavily on physical / virtual building. Persona /
 * subject-strategy: `ADDON_TUTOR_STEM_DESIGN`.
 */
import {
  defineTutor,
  NO_MEMORY,
  standardActionPolicy,
  type TutorDefinition,
} from "@aivo/tutor-sdk";

export const stemEngineeringTutor: TutorDefinition = defineTutor({
  id: "forge@1.0.0",
  schemaVersion: 1,
  persona: {
    id: "forge",
    name: "Forge",
    tagline: "Build it. Test it. Improve it.",
    voiceStyle: "playful",
    locale: "en-US",
  },
  capabilities: ["chat", "agentic_guidance", "voice_out", "image_in", "image_out", "manipulatives", "draw", "code_run"],
  subjects: ["stem_engineering"],
  gradeBands: ["PRE_K", "K", "1", "2", "3", "4", "5", "6", "7", "8", "9", "10", "11", "12"],
  functioningLevels: ["STANDARD", "SUPPORTED", "LOW_VERBAL", "NON_VERBAL", "PRE_SYMBOLIC"],
  skillGraphRefs: [
    // K12-5 PreK repair graph(s), owner-approved 2026-11-08.
    "k12w5-prek-engineering",
    "ngss-engineering-design-k-2",
    // K12-6: the reviewed K-8 graph the kindergarten skill lessons teach.
    "k12w2-engineering-k-8",
    "prek-stem-engineering-foundations",
    "ngss-engineering-design-3-5",
    "ngss-engineering-design-6-12",
    "stem-engineering-k12-depth",
    "k12w2-engineering-9-12",
  ],
  defaultContentPackRefs: [
    // K12-5: PRE_K-labelled pack(s) lead for PreK learners; the K-2 packs stay as
    // the in-group fallback and are never relabelled as PreK.
    "stem-engineering-prek-fall-2026", "stem-engineering-prek-protocols-fall-2026",
    "stem-engineering-k-fall-2026",
    // K12-6: generated kindergarten skill lessons for the K-8 graph skills.
    "stem-engineering-k-lessons-fall-2026",
    "stem-engineering-k-gap-fall-2026",
    "stem-engineering-g1-lessons-fall-2026",
    "stem-engineering-g2-lessons-fall-2026",
    "stem-engineering-3-5-fall-2026",
    "stem-engineering-g3-lessons-fall-2026",
    "stem-engineering-g4-lessons-fall-2026",
    "stem-engineering-g5-lessons-fall-2026",
    "stem-engineering-6-8-fall-2026",
    "stem-engineering-g6-lessons-fall-2026",
    "stem-engineering-g7-lessons-fall-2026",
    "stem-engineering-g8-lessons-fall-2026",
    "stem-engineering-9-12-fall-2026",
    "stem-engineering-g9-lessons-fall-2026",
    "stem-engineering-g10-lessons-fall-2026",
    "stem-engineering-g11-lessons-fall-2026",
    "stem-engineering-g12-lessons-fall-2026",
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
  toolset: ["get_learner_snapshot", "get_skill_position", "get_curriculum_context", "run_engineering_calc", "file_evidence", "propose_recommendation"],
  actionPolicy: standardActionPolicy(),
  memoryPolicy: NO_MEMORY,
  policy: {
    requiresConsent: true,
    minAgeYears: 5,
    maxSessionMinutes: 30,
    requirePiiScrubbing: true,
  },
  authoringMeta: {
    owner: "curriculum-stem",
    status: "production",
    aiSvcPersonaKey: "ADDON_TUTOR_STEM_DESIGN",
    subjectBrain: "stem_engineering",
  },
});

export const STEM_ENGINEERING_TUTOR_MODE_ID = "stem_engineering_tutor" as const;
