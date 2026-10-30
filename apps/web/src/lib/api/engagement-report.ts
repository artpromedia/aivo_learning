import { z } from "zod";
import type { Result } from "../contracts/types";
import { viaService } from "./wire/transport";

export const engagementReportSchema = z.object({
  tenantId: z.string().min(1),
  dau: z.number().nonnegative(),
  wau: z.number().nonnegative(),
  mau: z.number().nonnegative(),
  xpDau: z.number().nonnegative(),
  xpWau: z.number().nonnegative(),
  xpMau: z.number().nonnegative(),
  enrolledLearners: z.number().int().nonnegative().nullable(),
  cohortReturn30dPct: z.number().min(0).max(100).nullable(),
  learningMinutes: z.number().nonnegative(),
  learningMinutesBasis: z.string().min(1),
  attendanceProxyPct: z.number().min(0).max(100),
}).strict();

export type EngagementReport = z.infer<typeof engagementReportSchema>;

const cohortOutcomesSchema = z.union([
  z.object({
    contractVersion: z.literal("engagement-cohort-outcomes.v1"),
    tenantId: z.string().min(1),
    asOf: z.string().datetime(),
    windowDays: z.number().int().positive(),
    cohortSize: z.number().int().nonnegative().nullable(),
    abandonment: z.object({
      startedRuns: z.number().int().nonnegative(),
      abandonedRuns: z.number().int().nonnegative(),
      abandonmentPct: z.number().min(0).max(100).nullable(),
      basis: z.string().min(1),
    }).strict(),
    interventions: z.union([
      z.object({ status: z.literal("not_measured") }).strict(),
      z.object({
        reviewed: z.number().int().nonnegative(),
        outcomes: z.array(z.object({
          interventionType: z.string().min(1),
          delivered: z.number().int().nonnegative(),
          returnedWithin7d: z.number().int().nonnegative(),
          returnPct: z.number().min(0).max(100).nullable(),
        }).strict()),
        basis: z.string().min(1),
      }).strict(),
    ]),
  }).strict(),
  z.object({
    contractVersion: z.literal("engagement-cohort-outcomes.v1"),
    tenantId: z.string().min(1),
    asOf: z.string().datetime(),
    windowDays: z.number().int().positive(),
    cohortSize: z.number().int().nonnegative().nullable(),
    abandonment: z.object({ status: z.literal("not_measured") }).strict(),
    interventions: z.union([
      z.object({ status: z.literal("not_measured") }).strict(),
      z.object({
        reviewed: z.number().int().nonnegative(),
        outcomes: z.array(z.object({
          interventionType: z.string().min(1),
          delivered: z.number().int().nonnegative(),
          returnedWithin7d: z.number().int().nonnegative(),
          returnPct: z.number().min(0).max(100).nullable(),
        }).strict()),
        basis: z.string().min(1),
      }).strict(),
    ]),
  }).strict(),
]);

export type EngagementCohortOutcomes = z.infer<typeof cohortOutcomesSchema>;

export async function getDistrictEngagementReport(signal?: AbortSignal): Promise<Result<EngagementReport>> {
  try {
    const response = await fetch("/api/district/analytics/engagement-report", {
      credentials: "same-origin",
      headers: { accept: "application/json" },
      signal,
    });
    const payload = await response.json().catch(() => null) as { data?: unknown; error?: { code?: string } } | null;
    if (response.status === 401) {
      return { status: "error", error: { code: "UNAUTHORIZED", message: "Engagement reporting access is unauthorized" } };
    }
    if (response.status === 403) {
      return { status: "error", error: { code: "FORBIDDEN", message: "Engagement reporting access is forbidden" } };
    }
    if (!response.ok || !payload || !("data" in payload)) {
      return {
        status: "error",
        error: { code: payload?.error?.code ?? "SERVICE_UNAVAILABLE", message: "Engagement report unavailable" },
      };
    }
    const parsed = engagementReportSchema.safeParse(payload.data);
    if (!parsed.success) {
      return { status: "error", error: { code: "CONTRACT_INVALID", message: "Engagement report response was invalid" } };
    }
    return { status: "success", data: parsed.data };
  } catch {
    return { status: "error", error: { code: "SERVICE_UNAVAILABLE", message: "Engagement report unavailable" } };
  }
}

export function getEngagementCohortOutcomes(signal?: AbortSignal): Promise<Result<EngagementCohortOutcomes>> {
  return viaService(
    "engagement",
    "/api/engagement/operator/cohort-outcomes?windowDays=30",
    (wire) => cohortOutcomesSchema.parse(wire),
    async () => ({ status: "error", error: { code: "SERVICE_UNAVAILABLE", message: "Engagement outcomes unavailable" } }),
    { signal, contractErrors: true, supportReason: "district engagement outcomes" },
  );
}
