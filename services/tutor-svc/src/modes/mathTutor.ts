/**
 * Math tutor — `@aivo/tutor-sdk` `TutorDefinition`.
 *
 * Implements the v2.1 declarative-tutor pattern: per-mode authoring is
 * a `TutorDefinition` (data) consumed by `@aivo/tutor-runtime`, NOT a
 * bespoke runtime. Speech Buddy keeps its dedicated session lifecycle;
 * all domain tutors use the shared agentic runtime.
 *
 * The skill graphs include the reviewed K–8 expansion used by the
 * Grade 3–5 lesson packs. Default packs cover PreK through Grade 5.
 */
import {
  defineTutor,
  STANDARD_MEMORY,
  standardActionPolicy,
  type TutorDefinition,
} from "@aivo/tutor-sdk";

export const mathTutor: TutorDefinition = defineTutor({
  id: "math-coach@1.0.0",
  schemaVersion: 1,
  persona: {
    id: "nova",
    name: "Nova",
    tagline: "Your guide through the number galaxy.",
    voiceStyle: "playful",
    locale: "en-US",
  },
  capabilities: ["chat", "agentic_guidance", "voice_out", "image_in", "manipulatives", "draw"],
  subjects: ["math"],
  gradeBands: ["PRE_K", "K", "1", "2", "3", "4", "5", "6", "7", "8", "9", "10", "11", "12"],
  functioningLevels: ["STANDARD", "SUPPORTED", "LOW_VERBAL", "NON_VERBAL"],
  skillGraphRefs: [
    "prek-math-foundations",
    // K12-5 PreK repair graph (draft until early-childhood review); gives the
    // planner the PreK objectives the PRE_K pack teaches.
    "k12w5-prek-math",
    "ccss-math-k",
    "ccss-math-1-8",
    "ccss-math-9-12",
    "k12w1-math-k-8",
    "k12w2-math-9-12",
  ],
  defaultContentPackRefs: [
    // K12-5: the PRE_K-labelled pack leads for PreK learners; the K-2 packs
    // remain the in-group fallback and are never relabelled as PreK.
    "math-prek-fall-2026", "math-prek-protocols-fall-2026",
    "math-k-fall-2026",
    // K12-6: generated kindergarten skill lessons for the K-8 graph skills.
    "math-k-lessons-fall-2026",
    "math-k-gap-fall-2026",
    "math-1-fall-2026",
    "math-g1-lessons-fall-2026",
    "math-2-fall-2026",
    "math-g2-lessons-fall-2026",
    "math-3-fall-2026",
    "math-g3-lessons-fall-2026",
    "math-4-fall-2026",
    "math-g4-lessons-fall-2026",
    "math-5-fall-2026",
    "math-g5-lessons-fall-2026",
    "math-6-8-fall-2026",
    "math-g6-lessons-fall-2026",
    "math-g7-lessons-fall-2026",
    "math-g8-lessons-fall-2026",
    "math-9-12-fall-2026",
    "math-g9-algebra-lessons-fall-2026",
    "math-g9-functions-lessons-fall-2026",
    "math-g9-geometry-stats-lessons-fall-2026",
    "math-g11-lessons-fall-2026",
    "math-g12-lessons-fall-2026",
  ],
  // Honest coverage (remediation Sprint 01): a band is "authored" only when
  // ≥3 real production items back it AND a signed, non-draft skill graph
  // covers it — machine-checked by `pnpm curriculum:coverage`. K-8 rides
  // the standing item bank; 9-12 was completed by the K-12 program
  // (3 HS items per band on the reviewed ccss-math-9-12 graph, gate-
  // verified before this flip). PRE_K stays scaffold on the 0.1.0-draft
  // foundations graph. Provenance + operator-ratification posture:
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
  // S11: onboarded pilots carry the bounded write tools (evidence ledger
  // + parent-approved recommendation proposals).
  toolset: [
    "get_learner_snapshot",
    "get_skill_position",
    "get_curriculum_context",
    "read_math_work",
    "file_evidence",
    "propose_recommendation",
    "remember",
  ],
  actionPolicy: standardActionPolicy(),
  // S12: memory-onboarded pilot — consent-gated episodic memory.
  memoryPolicy: STANDARD_MEMORY,
  policy: {
    // `voice_out` is declared, so consent is required per the SDK
    // validator (`policy_consent_required_for_voice`). The runtime
    // gate for non-Speech-Buddy tutors short-circuits via the same
    // dev-allow-list as Speech Buddy until the generic consent UI
    // ships.
    requiresConsent: true,
    minAgeYears: 4,
    maxSessionMinutes: 15,
    requirePiiScrubbing: true,
  },
  authoringMeta: {
    owner: "curriculum-math",
    status: "production",
    aiSvcPersonaKey: "ADDON_TUTOR_MATH",
  },
});

export const MATH_TUTOR_MODE_ID = "math_coach" as const;
