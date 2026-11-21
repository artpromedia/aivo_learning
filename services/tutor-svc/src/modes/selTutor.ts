/**
 * Harmony — Social-Emotional Learning tutor (`@aivo/tutor-sdk`
 * `TutorDefinition`).
 *
 * SEL content can surface trauma-adjacent material; family consent is
 * required and PII scrubbing is mandatory. Persona / subject-strategy:
 * `ADDON_TUTOR_SEL`.
 */
import {
  defineTutor,
  NO_MEMORY,
  standardActionPolicy,
  type TutorDefinition,
} from "@aivo/tutor-sdk";

export const selTutor: TutorDefinition = defineTutor({
  id: "harmony@1.0.0",
  schemaVersion: 1,
  persona: {
    id: "harmony",
    name: "Harmony",
    tagline: "All feelings are welcome here.",
    voiceStyle: "calm",
    locale: "en-US",
  },
  capabilities: ["chat", "agentic_guidance", "voice_out", "image_in", "draw"],
  subjects: ["sel"],
  gradeBands: ["PRE_K", "K", "1", "2", "3", "4", "5", "6", "7", "8", "9", "10", "11", "12"],
  functioningLevels: ["STANDARD", "SUPPORTED", "LOW_VERBAL", "NON_VERBAL", "PRE_SYMBOLIC"],
  skillGraphRefs: [
    // K12-5 PreK repair graph(s), owner-approved 2026-11-08.
    "k12w5-prek-social",
    "prek-sel-foundations",
    "casel-sel-k2",
    "casel-sel-3-12",
    "sel-k12-depth",
    "k12w1-sel-k-8",
    "k12w2-sel-9-12",
  ],
  defaultContentPackRefs: [
    // K12-5: PRE_K-labelled pack(s) lead for PreK learners; the K-2 packs stay as
    // the in-group fallback and are never relabelled as PreK.
    "sel-prek-fall-2026", "sel-prek-protocols-fall-2026",
    "sel-k-fall-2026",
    "sel-k2-fall-2026",
    // K12-6: generated kindergarten skill lessons for the K-8 graph skills.
    "sel-k-lessons-fall-2026",
    "sel-k-gap-fall-2026",
    "sel-g1-lessons-fall-2026",
    "sel-g2-lessons-fall-2026",
    "sel-3-5-fall-2026",
    "sel-3-5-depth-fall-2026",
    "sel-g3-lessons-fall-2026",
    "sel-g4-lessons-fall-2026",
    "sel-g5-lessons-fall-2026",
    "sel-6-8-fall-2026",
    "sel-6-8-loops-fall-2026",
    "sel-g6-lessons-fall-2026",
    "sel-g7-lessons-fall-2026",
    "sel-g8-lessons-fall-2026",
    "sel-9-12-fall-2026",
    "sel-9-12-depth-fall-2026",
    "sel-g9-lessons-fall-2026",
    "sel-g10-lessons-fall-2026",
    "sel-g11-lessons-fall-2026",
    "sel-g12-lessons-fall-2026",
  ],
  // Honest coverage (remediation Sprint 01): a band is "authored" only when
  // ≥3 real production items back it AND a signed, non-draft skill graph
  // covers it — machine-checked by `pnpm curriculum:coverage`.
  // The CASEL bank cleared 3/5/8 at the audited SHA; the K-12 program
  // authored the remaining bands and the sel-k12-depth graph nodes
  // (gate-verified before this flip). PRE_K stays scaffold on the
  // 0.1.0-draft foundations graph. Provenance + ratification posture:
  // docs/quality/tutor-k12-completion-program.md.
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
  toolset: ["get_learner_snapshot", "get_skill_position", "get_curriculum_context", "select_regulation_activity", "file_evidence", "propose_recommendation"],
  actionPolicy: standardActionPolicy({
    SUPPORTED: [
      "advance",
      "remediate",
      "switch_modality",
      "insert_scaffold",
      "offer_break",
      "end_early",
      "present_surface",
    ],
  }),
  memoryPolicy: NO_MEMORY,
  policy: {
    requiresConsent: true,
    minAgeYears: 4,
    maxSessionMinutes: 15,
    requirePiiScrubbing: true,
  },
  authoringMeta: {
    owner: "curriculum-sel",
    status: "production",
    aiSvcPersonaKey: "ADDON_TUTOR_SEL",
  },
});

export const SEL_TUTOR_MODE_ID = "sel_tutor" as const;
