/**
 * Chrono — History & Social Studies tutor (`@aivo/tutor-sdk` `TutorDefinition`).
 *
 * Chrono uses time-travel narratives and primary-source analysis. Per
 * the brand catalog Chrono is gated to MIDDLE+HIGH tiers, so we ship
 * grade bands 3+ here. Persona / subject-strategy:
 * `ADDON_TUTOR_HISTORY` in `ai-svc` `tutor_personas.py`.
 */
import {
  defineTutor,
  NO_MEMORY,
  standardActionPolicy,
  type TutorDefinition,
} from "@aivo/tutor-sdk";

export const historyTutor: TutorDefinition = defineTutor({
  id: "chrono@1.0.0",
  schemaVersion: 1,
  persona: {
    id: "chrono",
    name: "Chrono",
    tagline: "Step into the timeline.",
    voiceStyle: "calm",
    locale: "en-US",
  },
  capabilities: ["chat", "agentic_guidance", "voice_out", "image_in", "draw"],
  subjects: ["social_studies"],
  gradeBands: ["PRE_K", "K", "1", "2", "3", "4", "5", "6", "7", "8", "9", "10", "11", "12"],
  functioningLevels: ["STANDARD", "SUPPORTED", "LOW_VERBAL", "NON_VERBAL"],
  skillGraphRefs: [
    // K12-6: the reviewed K-8 graph the kindergarten skill lessons teach.
    "k12w1-social-studies-k-8",
    // K12-5 PreK repair graph(s), owner-approved 2026-11-08.
    "k12w5-prek-social-studies",
    "prek-social-studies-foundations",
    "c3-social-studies-k2",
    "c3-social-studies-3-8",
    "c3-social-studies-9-12",
    "social-studies-k12-depth",
    "k12w2-social-studies-9-12",
  ],
  defaultContentPackRefs: [
    // K12-5: PRE_K-labelled pack(s) lead for PreK learners; the K-2 packs stay as
    // the in-group fallback and are never relabelled as PreK.
    "social-studies-prek-fall-2026", "social-studies-prek-protocols-fall-2026",
    "social-studies-k-fall-2026",
    // K12-6: generated kindergarten skill lessons for the K-8 graph skills.
    "social-studies-k-lessons-fall-2026",
    // K12-7: the first grade-1 and grade-2 social-studies packs — the C3 K-2
    // band indicators the sequence teaches at grade 1 (D2.Eco.1, D2.Geo.1,
    // D2.His.1) and grade 2 (D2.Civ.1, D2.His.2).
    "social-studies-1-fall-2026",
    "social-studies-g1-lessons-fall-2026",
    "social-studies-2-fall-2026",
    "social-studies-g2-lessons-fall-2026",
    "history-3-5-fall-2026",
    "social-studies-g3-lessons-fall-2026",
    "social-studies-g4-lessons-fall-2026",
    "social-studies-g5-lessons-fall-2026",
    "social-studies-6-8-fall-2026",
    "social-studies-6-8-loops-fall-2026",
    "social-studies-g6-lessons-fall-2026",
    "social-studies-g7-lessons-fall-2026",
    "social-studies-g8-lessons-fall-2026",
    "social-studies-9-12-fall-2026",
    "social-studies-g9-lessons-fall-2026",
    "social-studies-g10-lessons-fall-2026",
    "social-studies-g11-lessons-fall-2026",
    "social-studies-g12-lessons-fall-2026",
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
  toolset: ["get_learner_snapshot", "get_skill_position", "get_curriculum_context", "inspect_historical_source", "file_evidence", "propose_recommendation"],
  actionPolicy: standardActionPolicy(),
  memoryPolicy: NO_MEMORY,
  policy: {
    requiresConsent: true,
    minAgeYears: 5,
    maxSessionMinutes: 25,
    requirePiiScrubbing: true,
  },
  authoringMeta: {
    owner: "curriculum-social-studies",
    status: "production",
    aiSvcPersonaKey: "ADDON_TUTOR_HISTORY",
  },
});

export const HISTORY_TUTOR_MODE_ID = "history_tutor" as const;
