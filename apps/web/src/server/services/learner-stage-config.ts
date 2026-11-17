import { createTenantFlagResolver } from "@aivo/feature-flags";
import { serviceBaseUrl, buildUpstreamUrl } from "@/lib/services/registry";

export async function learnerStageEnabled(actor: { role: string; tenantId?: string | null; accessToken?: string } | null): Promise<boolean> {
  if (!actor || actor.role !== "learner" || !actor.tenantId || !actor.accessToken) return false;
  const token = actor.accessToken;
  const resolver = createTenantFlagResolver({
    loadOverrides: async () => {
      const base = serviceBaseUrl("identity");
      if (!base) return { learnerStageV1: false };
      if (!token) return { learnerStageV1: false };
      try {
        const response = await fetch(buildUpstreamUrl(base, ["api", "users", "me", "flags"], ""), {
          headers: { Authorization: `Bearer ${token}` }, cache: "no-store", signal: AbortSignal.timeout(5000),
        });
        if (!response.ok) return { learnerStageV1: false };
        const body = await response.json() as { flags?: { learnerStageV1?: boolean } };
        return { learnerStageV1: body.flags?.learnerStageV1 === true };
      } catch { return { learnerStageV1: false }; }
    },
  });
  return (await resolver.resolveForTenant(actor.tenantId)).learnerStageV1;
}
