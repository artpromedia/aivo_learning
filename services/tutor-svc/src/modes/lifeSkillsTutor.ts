/**
 * Compass — Life Skills & Executive Function tutor (`@aivo/tutor-sdk`
 * `TutorDefinition`).
 *
 * Compass activates the transition-planning module from age 14 forward.
 * Family consent is required because the planner reads vocational and
 * community-participation context that may include identifiable
 * caregiver information. Persona / subject-strategy:
 * `ADDON_TUTOR_LIFE_SKILLS`.
 */
import {
  defineTutor,
  NO_MEMORY,
  standardActionPolicy,
  type TutorDefinition,
} from "@aivo/tutor-sdk";

export const lifeSkillsTutor: TutorDefinition = defineTutor({
  id: "compass@1.0.0",
  schemaVersion: 1,
  persona: {
    id: "compass",
    name: "Compass",
    tagline: "One step at a time, you've got this.",
    voiceStyle: "calm",
    locale: "en-US",
  },
  capabilities: ["chat", "agentic_guidance", "voice_in", "voice_out", "image_in", "image_out"],
  subjects: ["life_skills", "executive_function"],
  gradeBands: ["PRE_K", "K", "1", "2", "3", "4", "5", "6", "7", "8", "9", "10", "11", "12", "ADULT"],
  functioningLevels: ["STANDARD", "SUPPORTED", "LOW_VERBAL", "NON_VERBAL", "PRE_SYMBOLIC"],
  skillGraphRefs: [
    // K12-5 PreK repair graph(s), owner-approved 2026-11-08.
    "k12w5-prek-life",
    "k12w5-prek-executive-function",
    "cec-life-skills-k-5",
    "cec-executive-function-k-12",
    "prek-life-skills-foundations",
    "prek-executive-function-foundations",
    "cec-life-skills-6-plus",
    "cec-life-skills-9-12",
    "k12w2-life-k-8",
    "k12w2-life-9-12",
    "k12w2-executive-function-k-8",
    "k12w2-executive-function-9-12",
  ],
  defaultContentPackRefs: [
    // K12-5: PRE_K-labelled pack(s) lead for PreK learners; the K-2 packs stay as
    // the in-group fallback and are never relabelled as PreK.
    "life-skills-prek-fall-2026", "life-skills-prek-protocols-fall-2026",
    "executive-function-prek-fall-2026", "executive-function-prek-protocols-fall-2026",
    "life-skills-k-fall-2026",
    // K12-6: generated kindergarten skill lessons for the K-8 graph skills.
    "life-skills-k-lessons-fall-2026",
    "executive-function-k-fall-2026",
    // K12-6: generated kindergarten skill lessons for the K-8 graph skills.
    "executive-function-k-lessons-fall-2026",
    // K12-8: grades 1–2 loops for life skills and executive function.
    "life-skills-1-2-fall-2026",
    "life-skills-g1-lessons-fall-2026",
    "life-skills-g2-lessons-fall-2026",
    "executive-function-1-2-fall-2026",
    "executive-function-g1-lessons-fall-2026",
    "executive-function-g2-lessons-fall-2026",
    "life-skills-6-plus-fall-2026",
    "life-skills-6-8-loops-fall-2026",
    "life-skills-g6-lessons-fall-2026",
    "life-skills-g7-lessons-fall-2026",
    "life-skills-g8-lessons-fall-2026",
    "executive-function-6-8-fall-2026",
    "executive-function-g6-lessons-fall-2026",
    "executive-function-g7-lessons-fall-2026",
    "executive-function-g8-lessons-fall-2026",
    "life-skills-3-5-fall-2026",
    "life-skills-g3-lessons-fall-2026",
    "life-skills-g4-lessons-fall-2026",
    "life-skills-g5-lessons-fall-2026",
    "executive-function-3-5-fall-2026",
    "executive-function-g3-lessons-fall-2026",
    "executive-function-g4-lessons-fall-2026",
    "executive-function-g5-lessons-fall-2026",
    "life-skills-9-12-fall-2026",
    "life-skills-9-12-depth-fall-2026",
    "life-skills-g9-lessons-fall-2026",
    "life-skills-g10-lessons-fall-2026",
    "life-skills-g11-lessons-fall-2026",
    "life-skills-g12-lessons-fall-2026",
    "executive-function-9-12-fall-2026",
    "executive-function-g9-lessons-fall-2026",
    "executive-function-g10-lessons-fall-2026",
    "executive-function-g11-lessons-fall-2026",
    "executive-function-g12-lessons-fall-2026",
  ],
  // Honest coverage (remediation Sprint 01): a band is "authored" only when
  // ≥3 real production items back it AND a signed, non-draft skill graph
  // covers it — machine-checked by `pnpm curriculum:coverage`.
  // life_skills + executive_function items together clear the bar K-8 at
  // the audited SHA; 9-12 transition-age items were completed by the
  // K-12 program (gate-verified before this flip). PRE_K stays scaffold
  // on the draft foundations graphs. Provenance + ratification posture:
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
    // production-gap-gate:allow-scaffold(ADULT) owner=curriculum-life-skills date=2026-06-10
    // ADULT transition content is attested out of GA scope. The band stays
    // declared so authors can preview it (AIVO_ALLOW_SCAFFOLD_CONTENT=true),
    // and planSession refuses it in production — fail-closed, regression-
    // tested in tests/tutor-session-route.test.ts (refused by default,
    // plannable only under the preview flag).
    ADULT: "scaffold",
  },
  // Wave E (S8): agent loop instruments + per-level action policy.
  toolset: ["get_learner_snapshot", "get_skill_position", "get_curriculum_context", "break_down_task", "file_evidence", "propose_recommendation"],
  actionPolicy: standardActionPolicy(),
  memoryPolicy: NO_MEMORY,
  policy: {
    requiresConsent: true,
    minAgeYears: 5,
    maxSessionMinutes: 30,
    requirePiiScrubbing: true,
  },
  authoringMeta: {
    owner: "curriculum-life-skills",
    status: "production",
    aiSvcPersonaKey: "ADDON_TUTOR_LIFE_SKILLS",
    transitionPlanningFromAge: "14",
  },
});

export const LIFE_SKILLS_TUTOR_MODE_ID = "life_skills_tutor" as const;
