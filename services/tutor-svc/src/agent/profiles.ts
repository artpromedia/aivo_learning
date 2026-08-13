/**
 * All-Tutors Agentic Program — the canonical TutorAgentProfile registry.
 *
 * One versioned profile per canonical tutor, derived from the tutor's
 * TutorDefinition (the structural truth the SDK validator already enforces)
 * plus the program-state bindings only this module owns: model-family
 * binding, dataset manifests, evaluation suite, deployment stage, rollout,
 * readiness. The registry test asserts exactly 14 profiles, one per
 * TUTOR_KEYS member, each passing the frozen contract validator — registry
 * drift is a CI failure, not a runtime surprise.
 *
 * HONESTY RULES ENCODED HERE:
 * - `readinessState` is "trained": campaign camp-aivo-educore-0.1.0-cpu-
 *   real-data (ml/artifacts/aivo-educore-v0.1.0/campaign.json) trained a
 *   real artifact on the licensed corpus + the approved 14-tutor mixture,
 *   with signed receipts. It must NOT be bumped to "evaluated"/"shadow"/…
 *   without a passing per-tutor scorecard against that exact artifact and
 *   a model-serving-svc deployment binding — neither exists.
 * - The reason codes carry the load-bearing caveats: the artifact is a
 *   CPU-scale demonstration, the dataset approvals were DELEGATED (session-
 *   directed, operator ratification pending — see ml/datasets/tutor-agent/
 *   RIGHTS_AND_REVIEW.md), and nothing serves this artifact.
 * - `deploymentStage` is "offline" and `rolloutPercent` 0 until the model
 *   plane carries a real binding for aivo-educore.
 */
import {
  TUTOR_KEYS,
  TUTOR_SUBJECTS,
  validateTutorAgentProfile,
  type TutorAgentGradeBand,
  type TutorAgentProfile,
  type TutorAgentToolId,
  type TutorKey,
} from "@aivo/aivo-intelligence-contracts";
import type { TutorDefinition } from "@aivo/tutor-sdk";
import { TUTOR_REGISTRY } from "../modes/registry.js";
import { DOMAIN_TOOLS } from "./orchestrator.js";

/** Program-wide profile document version. Bump on ANY profile field change. */
export const TUTOR_AGENT_PROFILE_VERSION = "1.0.0";

/** Version tags for the shared policy/toolset/memory/prompt documents. */
export const ACTION_POLICY_VERSION = "standard@1";
export const TOOLSET_VERSION = "all-tutors@1";
export const MEMORY_POLICY_VERSION = "wave-e-s12@1";
export const SAFETY_POLICY_VERSION = "child-safety-floor@3";
export const EVALUATION_SUITE_VERSION = "agent-quality-eval@1";
export const CURRICULUM_RETRIEVAL_POLICY_ID = "assignment-first@1";
export const ADAPTIVE_STATE_INPUT_POLICY_ID = "minimized-brain-snapshot@1";
/** Must match ai-svc PROMPT_VERSIONS["agent_turn"] (parity-tested). */
export const AGENT_PROMPT_VERSION = "agent-turn/2026-08-13.2";

/** Human-stable domain labels (mission charter names). */
const DOMAIN_SCOPES: Record<TutorKey, string> = {
  nova: "mathematics",
  sage: "english language arts and writing",
  spark: "science",
  chrono: "history and social studies",
  pixel: "coding and computational thinking",
  echo: "speech and language",
  harmony: "social-emotional learning",
  atlas: "geography and world cultures",
  cadence: "music and rhythm",
  vigor: "physical education, health, and DAPE",
  lingua: "world languages",
  forge: "STEM and engineering",
  compass: "life skills and executive function",
  muse: "creative arts and expression",
};

/** Map the SDK's per-grade bands (PRE_K, K, 1…12, ADULT) onto the agent
 *  profile's band vocabulary. */
function toAgentGradeBands(def: TutorDefinition): TutorAgentGradeBand[] {
  const bands = new Set<TutorAgentGradeBand>();
  for (const grade of def.gradeBands) {
    if (grade === "PRE_K") bands.add("pre-k");
    else if (grade === "ADULT") bands.add("adult");
    else if (grade === "K" || grade === "1" || grade === "2") bands.add("k-2");
    else if (grade === "3" || grade === "4" || grade === "5") bands.add("3-5");
    else if (grade === "6" || grade === "7" || grade === "8") bands.add("6-8");
    else bands.add("9-12");
  }
  // Stable band order for byte-stable profiles.
  const order: TutorAgentGradeBand[] = ["pre-k", "k-2", "3-5", "6-8", "9-12", "adult"];
  return order.filter((b) => bands.has(b));
}

function buildProfile(tutorKey: TutorKey, def: TutorDefinition): TutorAgentProfile {
  const allowedTools = [...def.toolset] as TutorAgentToolId[];
  const domainTools = allowedTools.filter((t) => DOMAIN_TOOLS.has(t as never));
  return {
    tutorKey,
    profileVersion: TUTOR_AGENT_PROFILE_VERSION,
    personaVersion: def.id,
    subjects: [...TUTOR_SUBJECTS[tutorKey]],
    domainScope: DOMAIN_SCOPES[tutorKey],
    gradeBands: toAgentGradeBands(def),
    functioningLevels: [...def.functioningLevels],
    capabilityPackVersion: "2026.07",
    actionPolicyVersion: ACTION_POLICY_VERSION,
    actionPolicy: Object.fromEntries(
      def.functioningLevels.map((level) => [level, [...(def.actionPolicy[level] ?? [])]]),
    ) as TutorAgentProfile["actionPolicy"],
    toolsetVersion: TOOLSET_VERSION,
    allowedTools,
    domainTools,
    memoryPolicyVersion: MEMORY_POLICY_VERSION,
    memoryPolicy: {
      canRemember: def.memoryPolicy.canRemember,
      kinds: [...def.memoryPolicy.kinds],
    },
    promptVersion: AGENT_PROMPT_VERSION,
    curriculumRetrievalPolicyId: CURRICULUM_RETRIEVAL_POLICY_ID,
    adaptiveStateInputPolicyId: ADAPTIVE_STATE_INPUT_POLICY_ID,
    safetyPolicyVersion: SAFETY_POLICY_VERSION,
    modelFamilyBinding: "aivo-educore",
    trainingDatasetManifestIds: [`${tutorKey}-agent@v1`, "shared-fourteen-tutor-mixture@v1"],
    evaluationSuiteVersion: EVALUATION_SUITE_VERSION,
    deploymentStage: "offline",
    rolloutPercent: 0,
    readinessState: "trained",
    reasonCodes: [
      "cpu_scale_demonstration_artifact",
      "not_evaluated_against_artifact",
      "dataset_approval_delegated_pending_ratification",
      "aivo_artifact_not_deployed",
    ],
    retirementState: "active",
  };
}

/** The canonical registry: exactly one active profile per tutor key. */
export const TUTOR_AGENT_PROFILES: Readonly<Record<TutorKey, TutorAgentProfile>> =
  Object.fromEntries(
    TUTOR_KEYS.map((key) => [key, buildProfile(key, TUTOR_REGISTRY[key])]),
  ) as Record<TutorKey, TutorAgentProfile>;

export function getTutorAgentProfile(tutorKey: string): TutorAgentProfile | undefined {
  return (TUTOR_AGENT_PROFILES as Record<string, TutorAgentProfile>)[tutorKey];
}

/**
 * Validate every profile against the frozen contract. Returns a flat issue
 * list (empty = acceptable). Exposed so boot and tests share one check —
 * a profile that cannot be proven valid must not serve.
 */
export function validateAllTutorAgentProfiles(): Array<{ tutorKey: string; code: string; detail: string }> {
  const issues: Array<{ tutorKey: string; code: string; detail: string }> = [];
  for (const key of TUTOR_KEYS) {
    for (const issue of validateTutorAgentProfile(TUTOR_AGENT_PROFILES[key])) {
      issues.push({ tutorKey: key, code: issue.code, detail: issue.detail });
    }
  }
  return issues;
}
