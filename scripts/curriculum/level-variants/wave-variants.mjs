import { mathKindergartenVariants } from "./math-k-operations.mjs";

const mathKindergartenReview = {
  writer: "codex-render-cx4-math-20261206",
  reviewer: "codex-storage-cx4-math-review-20261206",
  reviewedAt: "2026-12-06T22:25:26.911Z",
  batch: "cx4-kindergarten-math-operations-2026-12-06",
};

const preSymbolicReasons = {
  math: "These scored activities ask the learner to show a specific number, shape or data relationship. This pack has no reviewed object-based routine that observes participation in those relationships.",
  ela: "The reading activities require responses to print or language that an object choice alone cannot show. This pack has no separately authored early-literacy observation routine for those constructs.",
  writing: "The writing activities call for spelling, composing or evaluating written language. Participation with objects can support later writing but cannot demonstrate these writing constructs.",
  life_skills: "This pack assesses choices and decisions within specific daily routines. It has no separately authored activity that observes how the learner participates in a concrete part of those routines.",
  sel: "These activities assess recognition of feelings or strategies in scenarios. They have no separately authored concrete activity that observes participation without scoring a learner’s feelings.",
  speech: "This pack assesses particular speech or communication skills. A generic object choice cannot show a specific sound or communicative act, and no corresponding observation routine is authored here.",
  science: "These activities ask for a response to a specific observation, model or experiment. This pack has no separately authored concrete investigation and observation criteria for those concepts.",
  social_studies: "These activities assess specific ideas about people, places, rules or sources. They have no separately authored concrete activity whose observed response can be connected to those ideas.",
  geography: "The activities ask for responses about features or spatial relationships from maps and descriptions. No separately authored object-based spatial task aligns with the evidence in this pack.",
  coding: "This pack assesses the meaning of instructions, sequences or program behavior. It has no separately authored observable cause-and-effect routine tied to those concepts.",
  music: "These activities assess a musical distinction or decision. The pack lacks a separately authored listening, movement or access routine that can observe participation in that distinction.",
  pe_health: "These activities ask for a response to a movement, health or safety scenario. They do not include a separately authored accessible routine with evidence tied to the scenario’s specific skill.",
  world_languages: "These activities require understanding or use of specific language. An object choice without an authored language cue would not show what the learner understood or communicated.",
  stem_engineering: "The activities assess engineering relationships, materials or decisions. They have no separately authored hands-on routine with observable evidence tied to that relationship or decision.",
  executive_function: "These activities assess a particular planning or regulation strategy. The pack lacks a separately authored concrete routine for observing the learner using that strategy with supports.",
  creative_arts: "These activities assess an artistic decision or concept in context. No separately authored material choice or participation routine in this pack observes that decision or concept.",
};

export function waveUnclaimedLevels({ packId, packSubject }) {
  if (packId === "math-k-gap-fall-2026") return {};
  const reason = preSymbolicReasons[packSubject];
  if (!reason) throw new Error(`Missing PRE_SYMBOLIC construct reason for ${packId} (${packSubject})`);
  return { PRE_SYMBOLIC: reason };
}

export function reviewedWaveVariants(packId, activityId, assetLines) {
  if (packId !== "math-k-gap-fall-2026") return null;
  const { assets, NON_VERBAL, PRE_SYMBOLIC } = mathKindergartenVariants(activityId);
  for (const asset of assets) assetLines.push(`  ${JSON.stringify(asset)},`);
  const reviewed = (variant) => ({ ...variant, authoredBy: "agent_checked", agentReview: mathKindergartenReview });
  return { NON_VERBAL: reviewed(NON_VERBAL), PRE_SYMBOLIC: reviewed(PRE_SYMBOLIC) };
}
