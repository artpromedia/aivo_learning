import { internalSenderSecret, isDeployedEnvironment } from "@aivo/security/internal-service-token";
import type { BrainSnapshotLike } from "@aivo/lesson-shell";
import { serviceBaseUrl } from "@/lib/services/registry";

export type DiscoveryServing =
  | { kind: "legacy" | "unavailable" }
  | { kind: "held"; stage: "resume" | "finishing" | "review" | "needs_evidence" | "access"; session: string | null }
  | { kind: "active_legacy_revision"; revision: string; snapshot: BrainSnapshotLike }
  | { kind: "active"; revision: string; session: string; approvedAt: string; snapshot: BrainSnapshotLike };
const uuid = /^[a-f0-9]{8}(?:-[a-f0-9]{4}){3}-[a-f0-9]{12}$/i;
const isId = (v: unknown): v is string => typeof v === "string" && uuid.test(v);
function object(v: unknown): v is Record<string, unknown> {
  return v !== null && typeof v === "object" && !Array.isArray(v);
}
export function parseDiscoveryServing(value: unknown): DiscoveryServing {
  if (!object(value)) return { kind: "unavailable" };
  if (value.kind === "legacy") return { kind: "legacy" };
  if (value.kind === "held" && (value.stage === "resume" || value.stage === "finishing" || value.stage === "review" || value.stage === "needs_evidence" || value.stage === "access")
      && (value.session === null || isId(value.session))) {
    return { kind: "held", stage: value.stage, session: value.session };
  }
  if (value.kind === "active_legacy_revision" && isId(value.revision) && object(value.snapshot) && typeof value.snapshot.version === "number") {
    return {kind:"active_legacy_revision",revision:value.revision,snapshot:value.snapshot};
  }
  if (value.kind === "active" && isId(value.revision) && isId(value.session)
      && typeof value.approvedAt === "string" && Number.isFinite(Date.parse(value.approvedAt))
      && object(value.snapshot) && typeof value.snapshot.version === "number") {
    return { kind: "active", revision: value.revision, session: value.session,
      approvedAt: value.approvedAt, snapshot: value.snapshot };
  }
  return { kind: "unavailable" };
}

export async function readDiscoveryServing(tenantId: string, learnerId: string): Promise<DiscoveryServing> {
  const base = serviceBaseUrl("assessment");
  if (!base || !isId(tenantId) || !isId(learnerId)) {
    return { kind: isDeployedEnvironment() ? "unavailable" : "legacy" };
  }
  try {
    const response = await fetch(`${base}/internal/discovery/serving/${tenantId}/${learnerId}`, {
      headers: { "x-service-token": internalSenderSecret("INTERNAL_SERVICE_TOKEN") },
      cache: "no-store", signal: AbortSignal.timeout(2500),
    });
    return response.ok ? parseDiscoveryServing(await response.json()) : { kind: "unavailable" };
  } catch { return { kind: "unavailable" }; }
}
