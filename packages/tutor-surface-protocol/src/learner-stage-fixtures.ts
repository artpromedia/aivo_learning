import type { LearnerSnapshotV1, ScaffoldPatchV1 } from "./learner-stage-v1.js";

export const LEARNER_STAGE_PARITY_SNAPSHOT: LearnerSnapshotV1 = {
  version: 1,
  position: 0,
  ref: { sessionId: "p03-standard-run", problemId: "p03-number-choice", revision: 0 },
  skillId: "number-recognition", locale: "en",
  prompt: [{ id: "number-prompt", text: "Choose a number.", lang: "en" }],
  workspace: { kind: "choices", surfaceId: "number-choices", options: [{ id: "option:0", label: "2" }, { id: "option:1", label: "3" }] },
  allowedActions: ["submit", "help", "replay", "break", "exit"],
};
export const LEARNER_STAGE_PARITY_PATCH: ScaffoldPatchV1 = {
  version: 1, sessionId: "p03-standard-run", problemId: "p03-number-choice", patchId: "p03-hint", decisionId: "p03-decision",
  baseRevision: 0, revision: 1, support: "hint", draftPolicy: "retain",
  prompt: [{ id: "number-prompt-hint", text: "Look at each number before choosing.", lang: "en" }],
};

export const LEARNER_FRACTION_SNAPSHOT: LearnerSnapshotV1 = {
  ...LEARNER_STAGE_PARITY_SNAPSHOT, ref: { sessionId: "p06-run", problemId: "fraction-compare", revision: 0 },
  skillId: "compare-fractions", prompt: [{ id: "compare", text: "Compare 3/4 and 2/3 using equal wholes.", lang: "en" }],
  workspace: { kind: "choices", surfaceId: "fraction-symbols", options: [{ id: "left", label: "3/4" }, { id: "right", label: "2/3" }] },
};
export const LEARNER_FRACTION_REPRESENTATION: ScaffoldPatchV1 = {
  version: 1, sessionId: "p06-run", problemId: "fraction-compare", patchId: "fraction-bars", decisionId: "bars-decision",
  baseRevision: 0, revision: 1, support: "representation", draftPolicy: "park",
  workspace: { kind: "fraction-bar", surfaceId: "equal-bars", wholeId: "equal-whole", divisions: [4, 3], transferKey: "fraction-model" },
  prompt: [{ id: "bars-cue", text: "Use bars of the same length.", lang: "en" }], anchors: ["equal-whole", "left-bar", "right-bar"],
  provenance: { source: "deterministic-representation", policyId: "fraction-policy", requestId: "fraction-help", stepId: "fraction-compare", basePlanVersion: 0, structural: true },
};
export const LEARNER_FRACTION_WALKTHROUGH: ScaffoldPatchV1 = {
  ...LEARNER_FRACTION_REPRESENTATION, patchId: "fraction-walkthrough", decisionId: "walkthrough-decision", baseRevision: 1, revision: 2,
  support: "walkthrough", draftPolicy: "retain", exposesAnswer: true,
  provenance: { source: "authored-variant", policyId: "fraction-policy", requestId: "model-help", stepId: "fraction-compare", basePlanVersion: 1, structural: false },
  walkthrough: [
    { id: "align", cue: { id: "align-cue", text: "Line up the equal wholes.", lang: "en" }, sceneId: "equal-whole" },
    { id: "inspect", cue: { id: "inspect-cue", text: "Look at the shaded parts of each bar.", lang: "en" }, sceneId: "left-bar" },
  ],
};
export const LEARNER_ELA_SNAPSHOT: LearnerSnapshotV1 = {
  ...LEARNER_STAGE_PARITY_SNAPSHOT, ref: { sessionId: "p06-run", problemId: "reading", revision: 0 }, skillId: "initial-sound",
  prompt: [{ id: "reading-prompt", text: "Choose a word that starts with the sound you hear.", lang: "en" }],
  workspace: { kind: "choices", surfaceId: "words", options: [{ id: "word-a", label: "sun" }, { id: "word-b", label: "moon" }] },
};
export const LEARNER_ELA_HINT: ScaffoldPatchV1 = {
  ...LEARNER_STAGE_PARITY_PATCH, sessionId: "p06-run", problemId: "reading", patchId: "reading-hint", decisionId: "reading-decision",
  prompt: [{ id: "reading-cue", text: "Listen to the first sound in each word.", lang: "en" }],
};
export const LEARNER_SCIENCE_SNAPSHOT: LearnerSnapshotV1 = {
  ...LEARNER_ELA_SNAPSHOT, ref: { sessionId: "p06-run", problemId: "science", revision: 0 }, skillId: "observe-materials",
  prompt: [{ id: "science-prompt", text: "Select the material that allows light to pass through it.", lang: "en" }],
  workspace: { kind: "choices", surfaceId: "materials", options: [{ id: "material-a", label: "Glass" }, { id: "material-b", label: "Wood" }] },
};
export const LEARNER_SCIENCE_ACCESS: ScaffoldPatchV1 = {
  ...LEARNER_ELA_HINT, problemId: "science", patchId: "science-access", decisionId: "science-decision", support: "access",
  prompt: [{ id: "science-cue", text: "Which material lets light through?", lang: "en" }],
};
export const LEARNER_SPEECH_SNAPSHOT: LearnerSnapshotV1 = {
  ...LEARNER_ELA_SNAPSHOT, ref: { sessionId: "p06-run", problemId: "speech-alternative", revision: 0 },
  workspace: { kind: "speech", surfaceId: "spoken-words", audioPolicy: "alternative-required", alternateSurfaceId: "words" },
};
export const LEARNER_AAC_ALTERNATIVE: ScaffoldPatchV1 = {
  ...LEARNER_ELA_HINT, problemId: "speech-alternative", patchId: "aac", decisionId: "aac-decision", support: "access",
  workspace: LEARNER_ELA_SNAPSHOT.workspace, draftPolicy: "map", draftMap: [{ from: "spoken-a", to: "word-a" }, { from: "spoken-b", to: "word-b" }],
};
export const LEARNER_SEL_SNAPSHOT: LearnerSnapshotV1 = {
  ...LEARNER_ELA_SNAPSHOT, ref: { sessionId: "p06-run", problemId: "reflection", revision: 0 }, skillId: "self-reflection",
  prompt: [{ id: "reflection-cue", text: "What helped you feel ready today?", lang: "en" }],
  workspace: { kind: "text", surfaceId: "reflection", maxLength: 800, purpose: "reflection" },
};
export const LEARNER_ADAPTATION_SNAPSHOTS = [LEARNER_FRACTION_SNAPSHOT, LEARNER_ELA_SNAPSHOT, LEARNER_SCIENCE_SNAPSHOT, LEARNER_SPEECH_SNAPSHOT, LEARNER_SEL_SNAPSHOT];
export const LEARNER_ADAPTATION_PATCHES = [LEARNER_FRACTION_REPRESENTATION, LEARNER_FRACTION_WALKTHROUGH, LEARNER_ELA_HINT, LEARNER_SCIENCE_ACCESS, LEARNER_AAC_ALTERNATIVE];

const interactionRef = LEARNER_FRACTION_SNAPSHOT.ref;
export const LEARNER_INTERACTION_FIXTURES = {
  keyboard: [{ type: "DRAFT_UPDATED", ref: interactionRef, draft: { kind: "selection", surfaceId: "fraction-symbols", ids: ["left"] } }],
  assistive: [{ type: "DRAFT_UPDATED", ref: interactionRef, draft: { kind: "selection", surfaceId: "fraction-symbols", ids: ["right"] } }],
  composition: [{ type: "INTERACTION_STARTED", ref: interactionRef, interactionId: "ime", kind: "composition" }, { type: "COMPOSITION_SETTLED", ref: interactionRef, interactionId: "ime" }],
  ink: [{ type: "INTERACTION_STARTED", ref: interactionRef, interactionId: "stroke", kind: "gesture" }, { type: "GESTURE_SETTLED", ref: interactionRef, gestureId: "stroke", outcome: "ink" }],
  speech: [{ type: "INTERACTION_STARTED", ref: interactionRef, interactionId: "capture", kind: "gesture" }, { type: "GESTURE_SETTLED", ref: interactionRef, gestureId: "capture", outcome: "cancelled" }],
  drag: [{ type: "INTERACTION_STARTED", ref: interactionRef, interactionId: "drag", kind: "gesture" }, { type: "GESTURE_SETTLED", ref: interactionRef, gestureId: "drag", outcome: "moved" }],
} as const;
