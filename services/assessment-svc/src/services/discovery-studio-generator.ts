import { parseDiscoveryActivity, type DiscoveryActivity } from "@aivo/aivo-intelligence-contracts";
import { aiSvcHeaders } from "../lib/ai-svc-auth.js";
import { baselineItemMode, collectAssessmentCertificationErrors } from "./baseline-item-mode.js";
import { ALLOWED_KINDS, DiscoveryEngineUnavailable, STUDIO_MODEL_POLICY, STUDIO_PROMPT_VERSION,
  validateProbe, type DiscoveryIssue, type StudioSection } from "./discovery-studio-scoring.js";

export const frames = {
  plain: "",
  compare: "Look at each choice before you decide.",
  pace: "You can take your time.",
} as const;

type ModelInput = {
  task: "frame" | "probe";
  section: StudioSection;
  gradeBand: string;
  objective: string;
  seedPrompt: string;
  theme: string | null;
  avoidTopics: string[];
  locale: string;
  availableKinds: readonly string[];
  preferredInput: string | null;
  supports: DiscoveryActivity["supports"];
};
export type GeneratedSurface = Pick<DiscoveryIssue, "activity" | "provenance" | "privateRubric">;

export function studioCertified(): boolean {
  if (baselineItemMode() === "reviewed_bank") return false;
  const path = process.env.ASSESSMENT_STUDIO_SCORECARD_PATH;
  const errors = collectAssessmentCertificationErrors(
    { ...process.env, ASSESSMENT_SCORECARD_PATH: path },
    undefined,
    { promptVersion: STUDIO_PROMPT_VERSION, modelPolicyVersion: STUDIO_MODEL_POLICY },
  );
  return errors.length === 0;
}

export async function generateStudioSurface(
  tenantId: string, input: ModelInput, anchor: DiscoveryActivity, rubric: DiscoveryIssue["privateRubric"],
): Promise<GeneratedSurface> {
  const url = process.env.AI_SVC_URL?.trim().replace(/\/+$/, "");
  if (!url) throw new DiscoveryEngineUnavailable("configuration","ai_endpoint_missing");
  const res = await fetch(url + "/api/ai/discovery/studio-item", {
    method: "POST", headers: aiSvcHeaders(), redirect: "error", signal: AbortSignal.timeout(30000),
    body: JSON.stringify({ ...input, tenantId, promptVersion: STUDIO_PROMPT_VERSION }),
  });
  if (!res.ok) throw new DiscoveryEngineUnavailable("model", "generator_" + res.status);
  const data = await res.json() as Record<string,unknown>;
  if (!data || data.promptVersion !== STUDIO_PROMPT_VERSION || data.modelPolicy !== STUDIO_MODEL_POLICY ||
      data.objective !== input.objective || data.section !== input.section ||
      !["aivo-educore","aivo-tutor","aivo-reasoner"].includes(String(data.model)) ||
      typeof data.receiptId !== "string" || !data.receiptId.length) {
    throw new DiscoveryEngineUnavailable("model","invalid_model_receipt");
  }
  const provenance: DiscoveryIssue["provenance"] = {
    source: input.task === "frame" ? "model_frame" : "model_probe", model: String(data.model),
    receiptId: data.receiptId, modelVersion: typeof data.modelVersion === "string" ? data.modelVersion : null,
    deploymentId: typeof data.deploymentId === "string" ? data.deploymentId : null,
    promptVersion: STUDIO_PROMPT_VERSION, fallbackReason: null,
  };
  if (input.task === "frame") {
    const obj = data.candidate;
    const frame = (obj as {frame?: unknown} | null)?.frame;
    if (!obj || Object.keys(obj).length !== 1 || typeof frame !== "string" || !Object.hasOwn(frames,frame)) throw new Error("Invalid frame");
    const lead = input.locale.toLowerCase().startsWith("en") ? frames[frame as keyof typeof frames] : "";
    const activity = parseDiscoveryActivity({ ...anchor, prompt: [lead, anchor.prompt].filter(Boolean).join("\n\n") });
    return { activity, privateRubric: rubric, provenance };
  }
  const { id, skillId, domain, strand, supports } = anchor;
  const result = validateProbe(data.candidate, { id, skillId, domain, strand, supports }, input.section);
  if (!input.availableKinds.includes(result.activity.interaction.kind) ||
      !ALLOWED_KINDS[input.section].includes(result.activity.interaction.kind)) throw new Error("Unavailable interaction");
  return { ...result, provenance };
}
