import { callServerLoader } from "@/next-compat/server-action";
export type * from "@/server/services/analytics/learningModels";
type Svc = typeof import("@/server/services/analytics/learningModels");
/** tenantId is taken from the session server-side; only the window/filter travel. */
export const buildEvidenceModels = ((_db: unknown, opts: { sinceDays?: number; nowIso?: string; cohortFilter?: Record<string, string> }) =>
  callServerLoader("buildEvidenceModels", {
    sinceDays: opts.sinceDays,
    nowIso: opts.nowIso,
    cohortFilter: opts.cohortFilter,
  })) as unknown as Svc["buildEvidenceModels"];
