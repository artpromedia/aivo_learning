/**
 * Atlas — Geography & World Cultures tutor (`@aivo/tutor-sdk`
 * `TutorDefinition`).
 *
 * Atlas frames lessons as expeditions across continents. Persona /
 * subject-strategy: `ADDON_TUTOR_SOCIAL_STUDIES` (the persona file
 * keeps Atlas under the social-studies bucket; the runtime classifies
 * the subject as `geography` for skill-graph routing).
 */
import {
  defineTutor,
  NO_MEMORY,
  standardActionPolicy,
  type TutorDefinition,
} from "@aivo/tutor-sdk";

export const geographyTutor: TutorDefinition = defineTutor({
  id: "atlas@1.0.0",
  schemaVersion: 1,
  persona: {
    id: "atlas",
    name: "Atlas",
    tagline: "Today we travel together.",
    voiceStyle: "warm",
    locale: "en-US",
  },
  capabilities: ["chat", "agentic_guidance", "voice_out", "image_in", "image_out", "draw"],
  subjects: ["geography"],
  gradeBands: ["PRE_K", "K", "1", "2", "3", "4", "5", "6", "7", "8", "9", "10", "11", "12"],
  functioningLevels: ["STANDARD", "SUPPORTED", "LOW_VERBAL", "NON_VERBAL", "PRE_SYMBOLIC"],
  skillGraphRefs: [
    // K12-5 PreK repair graph(s), owner-approved 2026-11-08.
    "k12w5-prek-geography",
    "prek-geography-foundations",
    "ncge-geography-k2",
    "ncge-geography-3-12",
    "geography-k12-depth",
    "k12w2-geography-k-8",
    "k12w2-geography-9-12",
  ],
  defaultContentPackRefs: [
    // K12-5: PRE_K-labelled pack(s) lead for PreK learners; the K-2 packs stay as
    // the in-group fallback and are never relabelled as PreK.
    "geography-prek-fall-2026", "geography-prek-protocols-fall-2026",
    "geography-k-fall-2026",
    "geography-k2-fall-2026",
    // K12-6: generated kindergarten skill lessons for the K-8 graph skills.
    "geography-k-lessons-fall-2026",
    "geography-g1-lessons-fall-2026",
    "geography-g2-lessons-fall-2026",
    "geography-3-5-fall-2026",
    "geography-3-5-depth-fall-2026",
    "geography-g3-lessons-fall-2026",
    "geography-g4-lessons-fall-2026",
    "geography-g5-lessons-fall-2026",
    "geography-6-8-fall-2026",
    "geography-6-8-loops-fall-2026",
    "geography-g6-lessons-fall-2026",
    "geography-g7-lessons-fall-2026",
    "geography-g8-lessons-fall-2026",
    "geography-9-12-fall-2026",
    "geography-g9-lessons-fall-2026",
    "geography-g10-lessons-fall-2026",
    "geography-g11-lessons-fall-2026",
    "geography-g12-lessons-fall-2026",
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
  toolset: ["get_learner_snapshot", "get_skill_position", "get_curriculum_context", "lookup_geography_fact", "file_evidence", "propose_recommendation"],
  actionPolicy: standardActionPolicy(),
  memoryPolicy: NO_MEMORY,
  policy: {
    requiresConsent: true,
    minAgeYears: 5,
    maxSessionMinutes: 20,
    requirePiiScrubbing: true,
  },
  authoringMeta: {
    owner: "curriculum-geography",
    status: "production",
    aiSvcPersonaKey: "ADDON_TUTOR_SOCIAL_STUDIES",
  },
});

export const GEOGRAPHY_TUTOR_MODE_ID = "geography_tutor" as const;
