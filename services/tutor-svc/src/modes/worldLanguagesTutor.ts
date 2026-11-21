/**
 * Lingua — World Languages tutor (`@aivo/tutor-sdk` `TutorDefinition`).
 *
 * Lingua honours the learner's home language and uses bilingual
 * scaffolding from the Brain language profile. Locale is set to a
 * default English shell; the actual target/home language pair is
 * resolved at session start from `LearnerContext`. Persona /
 * subject-strategy: `ADDON_TUTOR_LANGUAGES`.
 */
import {
  defineTutor,
  NO_MEMORY,
  standardActionPolicy,
  type TutorDefinition,
} from "@aivo/tutor-sdk";

export const worldLanguagesTutor: TutorDefinition = defineTutor({
  id: "lingua@1.0.0",
  schemaVersion: 1,
  persona: {
    id: "lingua",
    name: "Lingua",
    tagline: "Two languages, one journey.",
    voiceStyle: "warm",
    locale: "en-US",
  },
  capabilities: ["chat", "agentic_guidance", "voice_in", "voice_out", "image_in"],
  subjects: ["world_languages"],
  gradeBands: ["PRE_K", "K", "1", "2", "3", "4", "5", "6", "7", "8", "9", "10", "11", "12"],
  functioningLevels: ["STANDARD", "SUPPORTED", "LOW_VERBAL", "NON_VERBAL"],
  skillGraphRefs: [
    // K12-5 PreK repair graph(s), owner-approved 2026-11-08.
    "k12w5-prek-world-languages",
    "actfl-world-languages-k-5",
    "prek-world-languages-foundations",
    "actfl-world-languages-novice-low",
    "actfl-world-languages-7-12",
    "k12w2-world-languages-k-8",
    "k12w2-world-languages-9-12",
  ],
  defaultContentPackRefs: [
    // K12-5: PRE_K-labelled pack(s) lead for PreK learners; the K-2 packs stay as
    // the in-group fallback and are never relabelled as PreK.
    "world-languages-prek-fall-2026", "world-languages-prek-protocols-fall-2026",
    "world-languages-k-fall-2026",
    // K12-6: generated kindergarten skill lessons for the K-8 graph skills.
    "world-languages-k-lessons-fall-2026",
    "world-languages-novice-low-fall-2026",
    "world-languages-g1-lessons-fall-2026",
    "world-languages-g2-lessons-fall-2026",
    "world-languages-3-5-fall-2026",
    "world-languages-g3-lessons-fall-2026",
    "world-languages-g4-lessons-fall-2026",
    "world-languages-g5-lessons-fall-2026",
    "world-languages-6-8-fall-2026",
    "world-languages-g6-lessons-fall-2026",
    "world-languages-g7-lessons-fall-2026",
    "world-languages-g8-lessons-fall-2026",
    "world-languages-9-12-fall-2026",
    "world-languages-9-12-depth-fall-2026",
    "world-languages-g9-lessons-fall-2026",
    "world-languages-g10-lessons-fall-2026",
    "world-languages-g11-lessons-fall-2026",
    "world-languages-g12-lessons-fall-2026",
  ],
  // Honest coverage (remediation Sprint 01): a band is "authored" only when
  // ≥3 real production items back it AND a signed, non-draft skill graph
  // covers it — machine-checked by `pnpm curriculum:coverage`.
  // K-12 completion (2026-09-01): hand-authored Spanish-starter depth
  // items and the reviewed ACTFL graphs clear that bar at every K-12 band
  // — verified by the gate before this matrix was flipped. Scope stays
  // honestly labeled Spanish-starter. PRE_K stays scaffold on the
  // 0.1.0-draft foundations graph. Provenance + operator-ratification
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
  toolset: ["get_learner_snapshot", "get_skill_position", "get_curriculum_context", "score_pronunciation", "get_language_activity", "file_evidence", "propose_recommendation"],
  actionPolicy: standardActionPolicy(),
  memoryPolicy: NO_MEMORY,
  policy: {
    requiresConsent: true,
    minAgeYears: 5,
    maxSessionMinutes: 25,
    requirePiiScrubbing: true,
  },
  authoringMeta: {
    owner: "curriculum-languages",
    status: "production",
    aiSvcPersonaKey: "ADDON_TUTOR_LANGUAGES",
  },
});

export const WORLD_LANGUAGES_TUTOR_MODE_ID = "world_languages_tutor" as const;
