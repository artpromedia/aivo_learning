/**
 * Pixel — Coding & Computational Thinking tutor (`@aivo/tutor-sdk`
 * `TutorDefinition`).
 *
 * Pixel teaches pair-programming style with game-design themes. The
 * `code_run` capability is reserved for the sandboxed code-runner tool
 * that lives in `ai-svc`; the runtime treats it as an authoring hint.
 * Persona / subject-strategy: `ADDON_TUTOR_CODING`.
 */
import {
  defineTutor,
  NO_MEMORY,
  standardActionPolicy,
  type TutorDefinition,
} from "@aivo/tutor-sdk";

export const codingTutor: TutorDefinition = defineTutor({
  id: "pixel@1.0.0",
  schemaVersion: 1,
  persona: {
    id: "pixel",
    name: "Pixel",
    tagline: "Let's build it together.",
    voiceStyle: "playful",
    locale: "en-US",
  },
  capabilities: ["chat", "agentic_guidance", "voice_out", "image_in", "image_out", "code_run", "draw"],
  subjects: ["coding"],
  gradeBands: ["PRE_K", "K", "1", "2", "3", "4", "5", "6", "7", "8", "9", "10", "11", "12"],
  functioningLevels: ["STANDARD", "SUPPORTED", "LOW_VERBAL"],
  skillGraphRefs: [
    // K12-5 PreK repair graph(s), owner-approved 2026-11-08.
    "k12w5-prek-coding",
    "prek-coding-foundations",
    "csta-coding-k2",
    "csta-coding-3-12",
    "coding-k12-depth",
    "k12w2-coding-k-8",
    "k12w2-coding-9-12",
  ],
  defaultContentPackRefs: [
    // K12-5: PRE_K-labelled pack(s) lead for PreK learners; the K-2 packs stay as
    // the in-group fallback and are never relabelled as PreK.
    "coding-prek-fall-2026", "coding-prek-protocols-fall-2026",
    "coding-k2-fall-2026",
    // K12-6: generated kindergarten skill lessons for the K-8 graph skills.
    "coding-k-lessons-fall-2026",
    "coding-1-fall-2026",
    // K12-7: the CSTA 1A band standards the sequence teaches at grade 1
    // (1A-AP-11, 1A-AP-12, and the 1A-DA-05 depth skill) and grade 2
    // (1A-AP-13, 1A-AP-15, 1A-NI-04). Each follows its grade's pack, so the
    // objective-bound planner falls through to it per objective.
    "coding-1-depth-fall-2026",
    "coding-2-fall-2026",
    "coding-2-depth-fall-2026",
    "coding-3-5-fall-2026",
    "coding-g3-lessons-fall-2026",
    "coding-6-8-fall-2026",
    "coding-g6-lessons-fall-2026",
    "coding-9-12-fall-2026",
    "coding-g9-lessons-fall-2026",
    "coding-g11-lessons-fall-2026",
  ],
  // Honest coverage (remediation Sprint 01): a band is "authored" only when
  // ≥3 real production items back it AND a signed, non-draft skill graph
  // covers it — machine-checked by `pnpm curriculum:coverage`.
  // K-12 completion (2026-09-01): hand-authored per-band depth items and
  // the reviewed depth graph clear that bar at every K-12 band — verified
  // by the gate before this matrix was flipped. PRE_K stays scaffold on
  // the 0.1.0-draft foundations graph. Provenance + operator-ratification
  // posture: docs/quality/tutor-k12-completion-program.md.
  // Sprint 09: K-2 flipped to authored LEGITIMATELY — real coding-k2/1/2
  // packs + >=3 pack-aligned production items per band now back them
  // (machine-checked by curriculum:coverage's promotion guard).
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
  toolset: ["get_learner_snapshot", "get_skill_position", "get_curriculum_context", "run_code", "file_evidence", "propose_recommendation"],
  actionPolicy: standardActionPolicy(),
  memoryPolicy: NO_MEMORY,
  policy: {
    requiresConsent: true,
    minAgeYears: 5,
    maxSessionMinutes: 25,
    requirePiiScrubbing: true,
  },
  authoringMeta: {
    owner: "curriculum-coding",
    status: "production",
    aiSvcPersonaKey: "ADDON_TUTOR_CODING",
    subjectBrain: "coding",
  },
});

export const CODING_TUTOR_MODE_ID = "coding_tutor" as const;
