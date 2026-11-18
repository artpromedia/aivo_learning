import type { LearnerStageCapabilities, Workspace } from "@aivo/tutor-surface-protocol";
import { registeredStudioSupported } from "@aivo/tutor-surface-protocol";

export type PlayerSurface = "next-web" | "ios-tablet" | "android-tablet";
export type Capability = "core" | "ink" | "spatial" | "read-aloud" | "speech-eval" | "scaffold" | "recognition";
export type EvidenceStatus = "passed" | "failed" | "device-proof-pending" | "not-enabled";
export type EligibilityResult =
  | { state: "enabled"; player: "learner-stage-v1"; capabilities: readonly Capability[] }
  | { state: "fallback"; reason: "flag" | "client" | "scope" | "content" | "version" };

const defaults: Readonly<Record<Capability, EvidenceStatus>> = Object.freeze({
  core: "passed", ink: "device-proof-pending", spatial: "device-proof-pending",
  "read-aloud": "not-enabled", "speech-eval": "device-proof-pending",
  scaffold: "passed", recognition: "passed",
});
export const CAPABILITY_MATRIX: Readonly<Record<PlayerSurface, Readonly<Record<Capability, EvidenceStatus>>>> = Object.freeze({
  "next-web": defaults, "ios-tablet": defaults, "android-tablet": defaults,
});
export const READ_ALOUD_CAPTURE_STATUS: EvidenceStatus = "not-enabled";

export function stageWorkspaceRegistered(workspace: Workspace): boolean {
  return workspace.kind !== "registered-studio" || registeredStudioSupported(workspace.rendererKey, workspace.rendererVersion);
}
export function resolveStageEligibility(facts: {
  flagEnabled: boolean; surface: PlayerSurface; clientSupported: boolean;
  scopeApproved: boolean; contentSupported: boolean; rendererVersion: number;
  requiredCapabilities?: readonly Capability[]; readAloudPlaybackServed?: boolean;
  speechEvalApproved?: boolean; approvedCaptureBuild?: boolean;
}): EligibilityResult {
  if (facts.flagEnabled !== true) return { state: "fallback", reason: "flag" };
  if (facts.clientSupported !== true || facts.approvedCaptureBuild === false || !Object.hasOwn(CAPABILITY_MATRIX, facts.surface)) {
    return { state: "fallback", reason: "client" };
  }
  if (facts.scopeApproved !== true) return { state: "fallback", reason: "scope" };
  if (facts.contentSupported !== true) return { state: "fallback", reason: "content" };
  if (facts.rendererVersion !== 1) return { state: "fallback", reason: "version" };
  const evidence = CAPABILITY_MATRIX[facts.surface];
  const capabilities = (Object.keys(evidence) as Capability[]).filter(
    (key) =>
      evidence[key] === "passed" ||
      (key === "read-aloud" && evidence[key] === "not-enabled" && facts.readAloudPlaybackServed === true) ||
      (key === "speech-eval" && facts.speechEvalApproved === true && facts.approvedCaptureBuild !== false),
  );
  if (facts.requiredCapabilities?.some((key) => !capabilities.includes(key))) return { state: "fallback", reason: "client" };
  return { state: "enabled", player: "learner-stage-v1", capabilities };
}

/** Intersect release evidence with the installed authority's negotiated capabilities. */
export function stageCapabilityAdapter(installed: LearnerStageCapabilities, eligibility: EligibilityResult): LearnerStageCapabilities | null {
  if (eligibility.state !== "enabled") return null;
  const enabled = new Set(eligibility.capabilities);
  return { ...installed,
    inputKinds: installed.inputKinds.filter((kind) => kind === "ink-ref" ? enabled.has("ink") : kind === "voice-ref" ? enabled.has("speech-eval") : kind === "manipulation" ? enabled.has("spatial") : enabled.has("core")),
    responseModes: installed.responseModes.filter((mode) => mode === "pen" ? enabled.has("ink") : mode === "voice" ? enabled.has("speech-eval") : enabled.has("core")),
    spatialWorkspaceV1: installed.spatialWorkspaceV1 === true && enabled.has("spatial"),
  };
}
