/**
 * Echo — Speech & Language tutor (`@aivo/tutor-sdk` `TutorDefinition`).
 *
 * Echo overlaps Speech Buddy. Speech Buddy owns the bespoke real-time
 * audio agent core (STT, VAD, TTS, dual safety filters). Echo's
 * declarative TutorDefinition runs the *non-audio* pathways — text +
 * image + AAC scaffolds — through the generic runtime. Voice
 * capabilities are declared here so the catalog UI can route audio
 * sessions over to Speech Buddy when appropriate; the consent gate is
 * inherited from Speech Buddy when audio is engaged.
 *
 * Persona / subject-strategy: `ADDON_TUTOR_SPEECH`.
 */
import {
  defineTutor,
  NO_MEMORY,
  standardActionPolicy,
  type TutorDefinition,
} from "@aivo/tutor-sdk";

export const speechTutor: TutorDefinition = defineTutor({
  id: "echo@1.0.0",
  schemaVersion: 1,
  persona: {
    id: "echo",
    name: "Echo",
    tagline: "Every voice matters.",
    voiceStyle: "warm",
    locale: "en-US",
  },
  capabilities: ["chat", "agentic_guidance", "voice_in", "voice_out", "image_in", "aac_input", "switch_scan"],
  subjects: ["speech"],
  gradeBands: ["PRE_K", "K", "1", "2", "3", "4", "5", "6", "7", "8", "9", "10", "11", "12"],
  functioningLevels: ["STANDARD", "SUPPORTED", "LOW_VERBAL", "NON_VERBAL", "PRE_SYMBOLIC"],
  skillGraphRefs: [
    // K12-6: the reviewed K-8 graph the kindergarten skill lessons teach.
    "k12w2-speech-k-8",
    // K12-8: the reviewed 9-12 graph the high-school depth loops teach.
    "k12w2-speech-9-12",
    // K12-5 PreK repair graph(s), owner-approved 2026-11-08.
    "k12w5-prek-speech",
    "prek-speech-foundations",
    "asha-speech-early",
    "asha-speech-school-age",
    "asha-speech-9-12",
    "asha-speech-k-2",
    // K12-9 Wave 4: u.speech.ccss-ela.sl-11-12-3 maps to ccss-ela.SL.11-12.3
    // in ccss-ela-9-12 (authored in ela-g11-lessons-fall-2026); appending it
    // after speech-g12 preserves speech-g9/10/11/12 lead order on derived plans.
    "ccss-ela-9-12",
  ],
  defaultContentPackRefs: [
    "speech-prek-fall-2026",
    "speech-prek-protocols-fall-2026",
    "speech-k-fall-2026",
    "speech-k-lessons-fall-2026",
    "speech-1-2-fall-2026",
    "speech-g1-lessons-fall-2026",
    "speech-g2-lessons-fall-2026",
    "speech-3-fall-2026",
    "speech-3-5-depth-fall-2026",
    "speech-g3-lessons-fall-2026",
    "speech-g4-lessons-fall-2026",
    "speech-g5-lessons-fall-2026",
    "speech-6-fall-2026",
    "speech-6-8-depth-fall-2026",
    "speech-g6-lessons-fall-2026",
    "speech-g7-lessons-fall-2026",
    "speech-g8-lessons-fall-2026",
    "speech-9-fall-2026",
    "speech-9-12-depth-fall-2026",
    "speech-g9-lessons-fall-2026",
    "speech-g10-lessons-fall-2026",
    "speech-g11-lessons-fall-2026",
    "speech-g12-lessons-fall-2026",
    // K12-9 Wave 4 cross-pack fallback for u.speech.ccss-ela.sl-11-12-3.
    "ela-g11-lessons-fall-2026",
    "speech-early-fall-2026",
  ],
  // Honest coverage (remediation Sprint 01): a band is "authored" only when
  // ≥3 real production items back it AND a signed, non-draft skill graph
  // covers it — machine-checked by `pnpm curriculum:coverage`.
  // The ASHA-aligned speech item bank clears that bar at every K-12
  // band; the K-12 program added the asha-speech-k-2 graph so the K-2
  // bands the items always served finally have graph nodes
  // (docs/quality/tutor-k12-completion-program.md).
  // Echo authored K-12 (owner directive 2026-06-12): every band is backed by
  // >=3 real ASHA-aligned production items (machine-checked by
  // curriculum:coverage) and the signed asha-speech early/school-age/9-12
  // graphs. PRE_K stays scaffold on the 0.1.0-draft foundations graph.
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
  toolset: ["get_learner_snapshot", "get_skill_position", "get_curriculum_context", "score_pronunciation", "file_evidence", "propose_recommendation"],
  actionPolicy: standardActionPolicy(),
  memoryPolicy: NO_MEMORY,
  policy: {
    // Voice sessions delegate to Speech Buddy, which enforces the full
    // consent + age + safety gate. Text/AAC sessions on this tutor
    // still require caregiver consent because voice is in the
    // capability list (the SDK validator enforces this).
    requiresConsent: true,
    minAgeYears: 4,
    maxSessionMinutes: 15,
    requirePiiScrubbing: true,
  },
  authoringMeta: {
    owner: "curriculum-speech",
    status: "production",
    aiSvcPersonaKey: "ADDON_TUTOR_SPEECH",
    audioDelegate: "speech-buddy",
    subjectBrain: "speech",
  },
});

export const SPEECH_TUTOR_MODE_ID = "speech_tutor" as const;
