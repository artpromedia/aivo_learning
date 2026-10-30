import "server-only";
import { svcJsonMeta } from "./server";
import {
  COMPLIANCE_SOURCE,
  parseEvidenceState,
  type WireComplianceControl,
} from "./compliance-evidence";
import type { OverviewSourceResult } from "./types";

export async function readComplianceEvidenceSource(): Promise<
  OverviewSourceResult<WireComplianceControl[]>
> {
  const readAt = new Date().toISOString();
  const result = await svcJsonMeta(
    "admin",
    "/api/admin-svc/compliance/controls",
  );
  const provenance = { source: COMPLIANCE_SOURCE, readAt };
  if (!result.ok) {
    return {
      ...provenance,
      data: null,
      state:
        result.reason === "forbidden"
          ? "permission_limited"
          : result.reason === "unconfigured"
            ? "not_configured"
            : "unavailable",
      reasonCode: result.reason,
      retryable: result.reason !== "forbidden",
    };
  }
  const wire = result.body as {
    controls?: unknown;
    generatedAt?: unknown;
  } | null;
  if (
    !Array.isArray(wire?.controls) ||
    !wire.controls.every((r: unknown) => {
      if (!r || typeof r !== "object") return false;
      const c = r as Record<string, unknown>;
      return (
        typeof c.id === "string" &&
        typeof c.label === "string" &&
        typeof c.status === "string" &&
        ["category", "evidence", "runbook", "lastCheckedAt"].every(
          (key) => c[key] === undefined || typeof c[key] === "string",
        )
      );
    })
  ) {
    return {
      ...provenance,
      data: null,
      state: "unavailable",
      reasonCode: "invalid_response",
      retryable: true,
    };
  }
  return {
    ...provenance,
    data: (wire.controls as WireComplianceControl[]).map((control) => ({
      ...control,
      evidenceState: parseEvidenceState(control.evidenceState),
    })),
    state: wire.controls.length ? "ok" : "empty",
    ...(typeof wire.generatedAt === "string"
      ? { sourceAsOf: wire.generatedAt }
      : {}),
  };
}
