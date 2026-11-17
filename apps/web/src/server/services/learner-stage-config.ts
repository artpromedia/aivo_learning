import { resolveEnterpriseFlags } from "@aivo/feature-flags";
import { serviceBaseUrl, buildUpstreamUrl } from "@/lib/services/registry";

export async function learnerStageEnabled(actor: { role: string; tenantId?: string | null; accessToken?: string } | null): Promise<boolean> {
  if (!actor || actor.role !== "learner" || !actor.tenantId || !actor.accessToken) return false;
  const token = actor.accessToken;
  const base = serviceBaseUrl("identity");
  if (!base) return false;
  try {
    const response = await fetch(buildUpstreamUrl(base, ["api", "users", "me", "flags"], ""), {
      headers: { Authorization: `Bearer ${token}` }, cache: "no-store", signal: AbortSignal.timeout(5000),
    });
    if (!response.ok) return false;
    const body = await response.json() as { flags?: { learnerStageV1?: boolean } };
    const flags = resolveEnterpriseFlags({ ...process.env, AIVO_FEATURE_LEARNER_STAGE_V1: body.flags?.learnerStageV1 === true ? "true" : "false" });
    return flags.learnerStageV1;
  } catch { return false; }
}
