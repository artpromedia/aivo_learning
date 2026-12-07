import type { EarlyCommunicationStage } from "@aivo/aivo-intelligence-contracts";
import type { Skill, SkillGraph } from "../types.js";

export interface EarlyLearningSkill extends Skill {
  /** A communication stage, independent of age, grade, or access method. */
  stage: EarlyCommunicationStage;
}

function skill(
  key: string,
  stage: EarlyCommunicationStage,
  title: string,
  description: string,
  evidence: string,
  prerequisiteKeys: string[] = [],
): EarlyLearningSkill {
  return {
    id: `aivo.early-learning.${key}`,
    stage,
    title,
    description,
    subject: "speech",
    gradeBand: "PRE_K",
    frameworkRefs: [],
    prerequisites: prerequisiteKeys.map((prerequisite) => `aivo.early-learning.${prerequisite}`),
    entryPoint: prerequisiteKeys.length === 0,
    evidenceStatements: [evidence],
  };
}

export const EARLY_LEARNING_SKILLS = {
  causeAndEffect: skill(
    "cause-and-effect", "pre_intentional", "An action changes something",
    "Something changes after my action.",
    "Notice a change in movement, orientation or vocalization after an adult models a single switch-controlled effect. Describe what happened without inferring intent.",
  ),
  contingency: skill(
    "contingency", "intentional", "Make the effect happen again",
    "I can make the change happen again.",
    "Repeat or signal for the same effect when it pauses, using an agreed access method.",
    ["cause-and-effect"],
  ),
  jointAttention: skill(
    "joint-attention", "unconventional", "Share attention",
    "I can share an activity with a partner.",
    "Direct a partner toward a shared object or event, or respond to the partner's cue toward it using any consistent signal.",
    ["contingency"],
  ),
  objectChoice: skill(
    "choice-objects", "conventional", "Choose between objects",
    "I can choose one of two objects.",
    "Select or decline one of two actual, reachable objects through an accessible input. Any valid preference is accepted.",
  ),
  photoChoice: skill(
    "choice-photos", "concrete_symbols", "Choose using photos",
    "I can choose what I want using a photo.",
    "Select or decline one of three photos of actual options and show whether the offered item matches the choice.",
    ["choice-objects"],
  ),
  symbolChoice: skill(
    "choice-symbols", "abstract_symbols", "Choose using symbols",
    "I can use a familiar symbol to make a choice.",
    "Use one of four familiar symbols to direct a real action, or decline the offered choices.",
    ["choice-photos"],
  ),
  requests: skill(
    "functional-requests", "conventional", "Tell someone what I need",
    "I can tell a partner what I need in my own way.",
    "Use a consistent accessible signal to request something, decline, ask for help, or indicate discomfort or another personal need.",
  ),
  routines: skill(
    "daily-routines", "concrete_symbols", "Take part in a routine",
    "I can choose my next step or ask for help.",
    "Anticipate or take a step in a familiar routine using real materials or photos, including an agreed way to change, pause or end the routine.",
  ),
  combinedMessage: skill(
    "combined-message", "language", "Combine parts of a message",
    "I can put ideas together to make my message clearer.",
    "Combine two meaningful words, signs, symbols or typed elements to clarify a chosen action or request.",
  ),
} as const;

/** Draft entry for the stage-based path. PRE_K is the legacy graph schema's
 * introductory band here; this graph does not determine the learner's age or
 * grade and is deliberately outside the grade-based production catalogue.
 * See the Communication Matrix's published structure (communicationmatrix.org)
 * for the conceptual progression. The skills and evidence are AIVO originals.
 */
export const aivoEarlyLearningGraph = {
  id: "aivo-early-learning-communication",
  title: "Early learning and communication",
  version: "0.1.0-draft",
  status: "draft",
  source: "AIVO original. Conceptual reference: Communication Matrix, https://communicationmatrix.org/.",
  framework: "AIVO-Early-Communication",
  subject: "speech",
  gradeBand: "PRE_K",
  skills: Object.values(EARLY_LEARNING_SKILLS),
} satisfies SkillGraph;
