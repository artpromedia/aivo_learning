import { bffMutate } from "./client";

export const PRIVACY_COMPLETION_DEPENDENCY = "B08/BR12: reviewed ownership/dispositions for every populated class + JSON/object stores";
export const SCOPED_PRIVACY_NOTICE = "Scoped to declared classes — fullDsarConfirmed: false; does not fulfill a full DSAR";
export const isPrivacyUuid = (value: string) => /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(value);
const record = (value: unknown): Record<string, unknown> => value && typeof value === "object" && !Array.isArray(value) ? value as Record<string, unknown> : {};
const text = (value: unknown) => value === undefined || value === null ? "Not recorded" : typeof value === "string" ? value : JSON.stringify(value);

export function privacyEvidenceEntries(evidence: unknown, timeline: unknown): Record<string, unknown>[] {
  const found: Record<string, unknown>[] = [];
  function visit(value: unknown) {
    if (Array.isArray(value)) { value.forEach(visit); return; }
    const entry = record(value);
    if (["scope", "coverage", "externalOwnersPending", "fullDsarConfirmed"].some((key) => key in entry)) found.push(entry);
    Object.values(entry).forEach((child) => { if (child && typeof child === "object") visit(child); });
  }
  visit(evidence);
  visit(timeline);
  return found;
}

export function privacyFulfillmentMessage(status: string, entries: readonly Record<string, unknown>[]) {
  if (status !== "fulfilled") return "◐ Full request fulfillment is not confirmed.";
  return entries.some((entry) => entry.fullDsarConfirmed === true)
    ? "✓ Full request fulfillment explicitly confirmed by recorded evidence."
    : "⚠ Fulfilled (scoped/unconfirmed) — not full request fulfillment.";
}

export interface PrivacyJob {
  id: string; tenantId: string; subjectId: string; operation: string; status: string;
  scope: string; coverage: string; classesDone: string; externalOwnersPending: string;
  owners: Array<{ name: string; ok: boolean; counts: string; error: string }>;
  exportsPurged: string; checkpointDigest: string; asOf: string; updatedAt: string;
  fullDsarConfirmed: false; legalHold: boolean;
}
export function adaptPrivacyJob(value: unknown): PrivacyJob {
  const row = record(value);
  if (typeof row.id !== "string" || typeof row.tenant_id !== "string" || typeof row.status !== "string" || !["planned", "running", "partial", "blocked", "complete", "cancelled"].includes(row.status)) throw new Error("invalid_privacy_job");
  const receipt = record(row.receipt_json);
  const checkpoint = record(row.checkpoint_json);
  return {
    id: row.id, tenantId: row.tenant_id, subjectId: text(row.subject_id), operation: text(row.operation), status: row.status,
    scope: text(receipt.scope), coverage: text(receipt.coverage), classesDone: text(receipt.classesDone),
    externalOwnersPending: text(receipt.externalOwnersPending),
    owners: Object.entries(record(checkpoint.__owners)).map(([name, raw]) => {
      const owner = record(raw);
      return { name, ok: owner.ok === true, counts: text(owner.counts), error: text(owner.error) };
    }),
    exportsPurged: text(checkpoint.__exportsPurged), checkpointDigest: text(receipt.checkpointDigest),
    asOf: text(receipt.asOf), updatedAt: text(row.updated_at), fullDsarConfirmed: false,
    legalHold: row.status === "blocked" && (row.reason === "legal_hold" || receipt.reason === "legal_hold" || checkpoint.reason === "legal_hold"),
  };
}

export type PrivacyRead<T> = { state: "ok"; data: T } | { state: "permission-limited" | "unavailable" | "not-found"; error: string };
export interface PrivacyCatalog { classes: unknown[]; scope: string; fullPhysicalCoverageCertified: false }
const base = "governance/api/governance/execution";
async function readPrivacy<T>(path: string, adapt: (wire: unknown) => T): Promise<PrivacyRead<T>> {
  try {
    const response = await fetch(`/api/bff/${path}`, { cache: "no-store", headers: { accept: "application/json" } });
    if (!response.ok) {
      const body = record(await response.json().catch(() => ({})));
      return { state: response.status === 403 ? "permission-limited" : response.status === 404 ? "not-found" : "unavailable", error: text(body.error ?? `HTTP_${response.status}`) };
    }
    return { state: "ok", data: adapt(await response.json()) };
  } catch { return { state: "unavailable", error: "Network or invalid response — current state unknown" }; }
}
export const readPrivacyJob = (id: string, tenantId: string) => readPrivacy(`${base}/jobs/${encodeURIComponent(id)}?tenantId=${encodeURIComponent(tenantId)}`, adaptPrivacyJob);
export const readPrivacyCatalog = () => readPrivacy(`${base}/catalog`, (wire): PrivacyCatalog => {
  const value = record(wire);
  if (!Array.isArray(value.classes) || typeof value.scope !== "string") throw new Error("invalid_catalog");
  return { classes: value.classes, scope: value.scope, fullPhysicalCoverageCertified: false };
});

export async function mutatePrivacyJob(action: "run" | "cancel", id: string, tenantId: string, token?: string) {
  const result = action === "run"
    ? await bffMutate("POST", `${base}/jobs/${encodeURIComponent(id)}/run`, { tenantId }, token)
    : await bffMutate("POST", `${base}/jobs/${encodeURIComponent(id)}/cancel`, { tenantId }, token);
  const current = await readPrivacyJob(id, tenantId);
  const notice = result.status === "error"
    ? result.error === "NETWORK" ? "Outcome unknown — re-read shows current state when available."
      : `Action response: ${result.error}. Re-read shows current state when available.`
    : "Action response received. Re-read shows current state when available; no completion is inferred from the action response.";
  return { result, current, notice };
}
