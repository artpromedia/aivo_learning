/**
 * Sage — English Language Arts tutor (`@aivo/tutor-sdk` `TutorDefinition`).
 *
 * Sage is a narrative-driven ELA tutor that turns reading and writing
 * into adventures. Personality + subject-strategy live in
 * `services/ai-svc/src/ai_svc/prompts/tutor_personas.py` under
 * `ADDON_TUTOR_ELA`; this declaration wires Sage into the runtime so
 * `planSession()` can adapt activities to the learner's profile.
 */
import {
  defineTutor,
  STANDARD_MEMORY,
  standardActionPolicy,
  type TutorDefinition,
} from "@aivo/tutor-sdk";

export const elaTutor: TutorDefinition = defineTutor({
  id: "sage@1.0.0",
  schemaVersion: 1,
  persona: {
    id: "sage",
    name: "Sage",
    tagline: "Where stories meet your voice.",
    voiceStyle: "warm",
    locale: "en-US",
  },
  capabilities: ["chat", "agentic_guidance", "voice_in", "voice_out", "image_in", "draw"],
  subjects: ["ela", "writing"],
  gradeBands: ["PRE_K", "K", "1", "2", "3", "4", "5", "6", "7", "8", "9", "10", "11", "12"],
  functioningLevels: ["STANDARD", "SUPPORTED", "LOW_VERBAL", "NON_VERBAL", "PRE_SYMBOLIC"],
  skillGraphRefs: [
    // K12-5 PreK repair graph(s), owner-approved 2026-11-08.
    "k12w5-prek-reading",
    "k12w5-prek-writing",
    "ccss-ela-k",
    "prek-ela-foundations",
    "prek-writing-foundations",
    "ccss-ela-1-8",
    "ccss-writing-k-8",
    "ccss-ela-9-12",
    "ccss-writing-9-12",
    "k12w1-reading-k-8",
    "k12w1-writing-k-8",
    "k12w2-reading-9-12",
    "k12w2-writing-9-12",
  ],
  defaultContentPackRefs: [
    // K12-5: PRE_K-labelled pack(s) lead for PreK learners; the K-2 packs stay as
    // the in-group fallback and are never relabelled as PreK.
    "ela-prek-fall-2026", "ela-prek-protocols-fall-2026",
    "writing-prek-fall-2026", "writing-prek-protocols-fall-2026",
    "ela-k-fall-2026",
    // K12-6: generated kindergarten skill lessons for the K-8 graph skills.
    "ela-k-lessons-fall-2026",
    "ela-1-fall-2026",
    // K12-7: reading foundations units. Each follows its grade's pack, so a
    // derived objective is unchanged and an assigned foundations objective
    // falls through to the pack that teaches it.
    "ela-1-foundations-fall-2026",
    "ela-g1-lessons-fall-2026",
    "ela-2-fall-2026",
    "ela-2-foundations-fall-2026",
    "ela-g2-lessons-fall-2026",
    "writing-k-fall-2026",
    // K12-6: generated kindergarten skill lessons for the K-8 graph skills.
    "writing-k-lessons-fall-2026",
    // K12-7: the first grade-1 and grade-2 writing units. They follow the
    // grade's reading pack, so the objective-bound planner reaches them for a
    // writing objective and the reading pack still leads a derived one.
    "writing-1-fall-2026",
    "writing-g1-lessons-fall-2026",
    "writing-2-fall-2026",
    "writing-g2-lessons-fall-2026",
    "ela-3-5-fall-2026",
    "ela-g3-lessons-fall-2026",
    "ela-g4-lessons-fall-2026",
    "ela-g5-lessons-fall-2026",
    "writing-3-5-fall-2026",
    "writing-g3-lessons-fall-2026",
    "writing-g4-lessons-fall-2026",
    "writing-g5-lessons-fall-2026",
    "ela-6-8-fall-2026",
    "ela-6-8-loops-fall-2026",
    "ela-g6-lessons-fall-2026",
    "ela-g7-lessons-fall-2026",
    "ela-g8-lessons-fall-2026",
    "writing-6-8-fall-2026",
    "writing-6-8-loops-fall-2026",
    "writing-g6-lessons-fall-2026",
    "writing-g7-lessons-fall-2026",
    "writing-g8-lessons-fall-2026",
    "ela-9-12-fall-2026",
    "ela-g9-lessons-fall-2026",
    "ela-g11-lessons-fall-2026",
    "writing-9-12-fall-2026",
    "writing-g9-lessons-fall-2026",
    "writing-g11-lessons-fall-2026",
  ],
  // Honest coverage (remediation Sprint 01): a band is "authored" only when
  // ≥3 real production items back it AND a signed, non-draft skill graph
  // covers it — machine-checked by `pnpm curriculum:coverage`. K-8 rides
  // the standing ela+writing banks; 9-12 was completed by the K-12
  // program (4 HS items per band on the reviewed ccss-ela-9-12 and
  // ccss-writing-9-12 graphs, gate-verified before this flip). PRE_K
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
  // S11: onboarded pilots carry the bounded write tools (evidence ledger
  // + parent-approved recommendation proposals).
  toolset: [
    "get_learner_snapshot",
    "get_skill_position",
    "get_curriculum_context",
    "analyze_writing",
    "file_evidence",
    "propose_recommendation",
    "remember",
  ],
  actionPolicy: standardActionPolicy(),
  // S12: memory-onboarded pilot — consent-gated episodic memory.
  memoryPolicy: STANDARD_MEMORY,
  policy: {
    requiresConsent: true,
    minAgeYears: 4,
    maxSessionMinutes: 20,
    requirePiiScrubbing: true,
  },
  authoringMeta: {
    owner: "curriculum-ela",
    status: "production",
    aiSvcPersonaKey: "ADDON_TUTOR_ELA",
  },
});

export const ELA_TUTOR_MODE_ID = "ela_tutor" as const;
