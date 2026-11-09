import "server-only";
import { svcJsonMeta } from "./server";
import { record, type D05Read } from "./d05-read-state";
import {
  parseSupportSession,
  supportConsentSchema,
  supportHistoryForDisplay,
  type SupportConsent,
  type SupportSession,
} from "./d05-support-state";

async function read<T>(
  service: "identity" | "billing",
  path: string,
  adapt: (body: unknown) => T,
): Promise<D05Read<T>> {
  const readAt = new Date().toISOString();
  try {
    const result = await svcJsonMeta(service, path);
    if (!result.ok)
      return {
        state:
          result.reason === "forbidden" ? "permission_limited" : "unavailable",
        data: null,
        readAt,
      };
    return {
      state: "ok",
      data: adapt(result.body),
      readAt: new Date().toISOString(),
    };
  } catch {
    return { state: "unavailable", data: null, readAt };
  }
}
export async function readSupportViewState() {
  const [active, history] = await Promise.all([
    read("identity", "/api/impersonation/active", (body) => {
      const value = record(body).active;
      return value === null ? null : parseSupportSession(value);
    }),
    read("identity", "/api/impersonation/history", (body) => {
      const value = record(body).sessions;
      if (!Array.isArray(value)) throw new Error("invalid sessions");
      return value.map(parseSupportSession);
    }),
  ]);
  const shown = [
    ...(active.state === "ok" && active.data ? [active.data] : []),
    ...supportHistoryForDisplay(active, history),
  ];
  const ids = [
    ...new Set(shown.flatMap((session) => (session.id ? [session.id] : []))),
  ].slice(0, 25);
  const entries = await Promise.all(
    ids.map(
      async (id) =>
        [
          id,
          await read(
            "identity",
            `/api/impersonation/sessions/${encodeURIComponent(id)}/consent`,
            (body) => supportConsentSchema.parse(body),
          ),
        ] as const,
    ),
  );
  const consents: Record<string, D05Read<SupportConsent>> = Object.fromEntries(
    entries,
  );
  return { active, history, consents };
}
export interface AdjustmentPolicy {
  version: string;
  status: string;
  proposed_by?: string;
  approved_by?: string;
  approved_at?: string;
}
export interface AdjustmentPolicies {
  policies: AdjustmentPolicy[];
  proposedDefaultPresent: boolean;
}
export function readAdjustmentPolicies(): Promise<D05Read<AdjustmentPolicies>> {
  return read("billing", "/api/billing/admin/adjustment-policies", (body) => {
    const wire = record(body);
    if (!Array.isArray(wire.policies)) throw new Error("invalid policies");
    const policies = wire.policies.map((value) => {
      const row = record(value);
      if (typeof row.version !== "string" || typeof row.status !== "string")
        throw new Error("invalid policy");
      for (const key of ["proposed_by", "approved_by", "approved_at"]) {
        if (row[key] != null && typeof row[key] !== "string")
          throw new Error("invalid approval evidence");
      }
      return row as unknown as AdjustmentPolicy;
    });
    return { policies, proposedDefaultPresent: wire.proposedDefault != null };
  });
}
export type { SupportSession };
