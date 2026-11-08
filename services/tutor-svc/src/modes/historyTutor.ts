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
    // K12-5 PreK repair graph (draft until early-childhood review); gives the
    // planner the PreK objectives the PRE_K pack teaches.
    "k12w5-prek-social-studies",
    "prek-social-studies-foundations",
    "c3-social-studies-k2",
    "c3-social-studies-3-8",
    "c3-social-studies-9-12",
    "social-studies-k12-depth",
  ],
  defaultContentPackRefs: [
    // K12-5 B09: the PRE_K-labelled pack leads for PreK learners; the K-2 packs
    // remain the in-group fallback and are never relabelled as PreK.
    // coverageMatrix.PRE_K stays scaffold until the graph is reviewed.
    "social-studies-prek-fall-2026",
    "social-studies-k-fall-2026",
    "history-3-5-fall-2026",
    "social-studies-6-8-fall-2026",
    "social-studies-9-12-fall-2026",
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
    PRE_K: "scaffold",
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
