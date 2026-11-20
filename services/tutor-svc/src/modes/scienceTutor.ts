/**
 * Spark — Science tutor (`@aivo/tutor-sdk` `TutorDefinition`).
 *
 * Spark is experiment-first: every session is framed as a discovery.
 * Persona / subject-strategy: `ADDON_TUTOR_SCIENCE` in `ai-svc`
 * `tutor_personas.py`. The runtime drives planning over the seeded
 * NGSS K–2 Physical Science graph; deeper grade bands ship with
 * subsequent NGSS content packs.
 */
import {
  defineTutor,
  NO_MEMORY,
  standardActionPolicy,
  type TutorDefinition,
} from "@aivo/tutor-sdk";

export const scienceTutor: TutorDefinition = defineTutor({
  id: "spark@1.0.0",
  schemaVersion: 1,
  persona: {
    id: "spark",
    name: "Spark",
    tagline: "Curiosity is the experiment.",
    voiceStyle: "playful",
    locale: "en-US",
  },
  capabilities: ["chat", "agentic_guidance", "voice_out", "image_in", "image_out", "manipulatives", "draw"],
  subjects: ["science"],
  gradeBands: ["PRE_K", "K", "1", "2", "3", "4", "5", "6", "7", "8", "9", "10", "11", "12"],
  functioningLevels: ["STANDARD", "SUPPORTED", "LOW_VERBAL", "NON_VERBAL", "PRE_SYMBOLIC"],
  skillGraphRefs: [
    // K12-5 PreK repair graph(s), owner-approved 2026-11-08.
    "k12w5-prek-science",
    "prek-science-foundations",
    "ngss-k2-physical-science",
    "ngss-science-3-8",
    "ngss-science-9-12",
    "k12w1-science-k-8",
    "k12w2-science-9-12",
    // K12-9 Wave 4: NGSS HS-ETS1-2 and HS-ETS1-3 are owned by Spark in the
    // science universe but map to engineering-design graphs; keeping them after
    // Spark's own science packs lets assigned HS-ETS objectives fall through
    // cleanly while science-9-12-fall-2026 leads derived Grade 9–12 sessions.
    "k12w2-engineering-9-12",
    "ngss-engineering-design-6-12",
  ],
  // Sprint 05: science-k-fall-2026 is the REAL hand-authored pack (5
  // activities); the previous ref pointed at the 3-activity template stub.
  defaultContentPackRefs: [
    // K12-5: PRE_K-labelled pack(s) lead for PreK learners; the K-2 packs stay as
    // the in-group fallback and are never relabelled as PreK.
    "science-prek-fall-2026", "science-prek-protocols-fall-2026",
    "science-k-fall-2026",
    "science-k2-fall-2026",
    // K12-6: generated kindergarten skill lessons for the K-8 graph skills.
    "science-k-lessons-fall-2026",
    "science-g1-lessons-fall-2026",
    "science-g2-lessons-fall-2026",
    "science-3-5-fall-2026",
    "science-g3-lessons-fall-2026",
    "science-g4-lessons-fall-2026",
    "science-g5-lessons-fall-2026",
    "science-6-8-fall-2026",
    "science-6-8-loops-fall-2026",
    "science-g6-lessons-fall-2026",
    "science-g7-lessons-fall-2026",
    "science-g8-lessons-fall-2026",
    "science-9-12-fall-2026",
    "science-g9-lessons-fall-2026",
    // K12-9 Wave 4 cross-pack fallback for NGSS HS-ETS1-2 & HS-ETS1-3.
    "stem-engineering-9-12-fall-2026",
    "stem-engineering-g9-lessons-fall-2026",
  ],
  // Honest coverage (remediation Sprint 01): a band is "authored" only when
  // ≥3 real production items back it AND a signed, non-draft skill graph
  // covers it — machine-checked by `pnpm curriculum:coverage`.
  // The NGSS bank cleared K/3/5/8 at the audited SHA; the K-12 program
  // authored the remaining bands (gate-verified before this flip). PRE_K
  // stays scaffold on the 0.1.0-draft foundations graph. Provenance +
  // ratification posture: docs/quality/tutor-k12-completion-program.md.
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
  toolset: ["get_learner_snapshot", "get_skill_position", "get_curriculum_context", "evaluate_science_answer", "file_evidence", "propose_recommendation"],
  actionPolicy: standardActionPolicy(),
  memoryPolicy: NO_MEMORY,
  policy: {
    requiresConsent: true,
    minAgeYears: 5,
    maxSessionMinutes: 20,
    requirePiiScrubbing: true,
  },
  authoringMeta: {
    owner: "curriculum-science",
    status: "production",
    aiSvcPersonaKey: "ADDON_TUTOR_SCIENCE",
  },
});

export const SCIENCE_TUTOR_MODE_ID = "science_tutor" as const;
