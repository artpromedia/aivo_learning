import "server-only";
import type { PlatformSource } from "@aivo/admin-contracts";
import { svcJsonMeta } from "./server";

/** Fixed admin-svc GET. Refusals and malformed responses never fall back to
 * previous evidence, a sibling owner, or an invented zero. */
export async function readIntelSummary<T>(
  path: string, source: string, parse: (value: unknown) => T,
  withheld: (state: PlatformSource<never>) => T,
): Promise<T> {
  const meta = await svcJsonMeta("admin","/api/admin-svc/platform/intel/" + path);
  const failure = (state:"unavailable"|"not_configured"|"permission_limited", reasonCode:string) => withheld({
    state, source, data:null, sourceAsOf:null, missingSources:[], reasonCode, readAt:new Date().toISOString(),
  });
  if (!meta.ok) {
    const denied = meta.reason === "forbidden" || meta.reason === "no_session" || meta.status === 401;
    return failure(denied ? "permission_limited" : meta.reason === "unconfigured" || meta.status === 404
      ? "not_configured" : "unavailable", meta.reason);
  }
  try { return parse(meta.body); }
  catch { return failure("unavailable","invalid_owner_response"); }
}
