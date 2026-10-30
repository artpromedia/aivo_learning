import "server-only";
import { svcJsonMeta } from "./server";
import { adaptContentPacks, type ContentPackFacts } from "./content-lifecycle";
import type { OverviewSourceResult } from "./types";

export async function readContentLifecycleSource(): Promise<OverviewSourceResult<ContentPackFacts[]>> {
  const provenance = { source: "admin-svc · /content-cms/packs", readAt: new Date().toISOString() };
  const result = await svcJsonMeta("admin", "/api/admin/content-cms/packs");
  if (!result.ok) return { ...provenance, data: null,
    state: result.reason === "forbidden" ? "permission_limited" : result.reason === "unconfigured" ? "not_configured" : "unavailable",
    reasonCode: result.reason };
  try {
    const data = adaptContentPacks(result.body);
    return { ...provenance, state: data.length ? "ok" : "empty", data };
  } catch {
    return { ...provenance, state: "unavailable", data: null, reasonCode: "invalid_response" };
  }
}
