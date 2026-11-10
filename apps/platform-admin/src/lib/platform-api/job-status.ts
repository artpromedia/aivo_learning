import type { JobRow } from "./types";

/**
 * admin-svc job rows carry `lastStatus` and a `freshness` report object
 * (`{ status, failed }`), not a flat status string.
 */
export function jobStatusOf(r: Record<string, unknown> | null | undefined): JobRow["status"] {
  const fresh = r?.freshness && typeof r.freshness === "object" ? (r.freshness as { failed?: unknown }) : null;
  const flat = typeof r?.freshness === "string" ? r.freshness : "";
  const s = String(r?.status ?? r?.lastStatus ?? flat).toLowerCase();
  if (fresh?.failed === true || s.includes("fail") || s.includes("error")) return "failed";
  if (s.includes("request")) return "requested";
  if (s.includes("run")) return "running";
  return "ok";
}
