/** B2 and B4. A verified assignment and exact subject binding precede projection. */
import { z } from "zod";
import {
  instant,
  pageCursor,
  pageEnvelope,
  pageLimit,
  platformEnvelope,
  quantity,
  sourceKey,
} from "./platform-source.js";

const id = z.string().uuid();
export const platformTenantParamsSchema = z.object({ tenantId: id }).strict();
export const platformTenantQuerySchema = z.union([
  z.object({ section: z.enum(["overview", "seats", "billing"]) }).strict(),
  z
    .object({ section: z.literal("contracts"), cursor: pageCursor.optional(), limit: pageLimit(25, 50) })
    .strict(),
]);

export const platformTenantSectionSchema = z.discriminatedUnion("section", [
  z
    .object({
      section: z.literal("overview"),
      result: platformEnvelope(
        z
          .object({
            id,
            name: z.string().trim().min(1).max(255),
            type: sourceKey,
            licensingTier: sourceKey.nullable(),
            status: sourceKey.nullable(),
          })
          .strict(),
      ),
    })
    .strict(),
  z
    .object({
      section: z.literal("seats"),
      result: platformEnvelope(
        z
          .object({
            used: quantity,
            allocated: quantity.nullable(),
            cap: quantity.nullable(),
            capMode: z.enum(["limited", "unlimited", "unknown"]),
          })
          .strict()
          .refine((v) => (v.capMode === "limited") === (v.cap !== null)),
      ),
    })
    .strict(),
  z
    .object({
      section: z.literal("billing"),
      result: platformEnvelope(
        z
          .object({
            subscriptionId: id.nullable(),
            plan: sourceKey.nullable(),
            paymentStatus: sourceKey.nullable(),
            status: sourceKey.nullable(),
          })
          .strict(),
      ),
    })
    .strict(),
  z
    .object({
      section: z.literal("contracts"),
      result: pageEnvelope(z.object({ id, status: sourceKey }).strict(), 50),
    })
    .strict(),
]);

export type PlatformTenantParams = z.infer<typeof platformTenantParamsSchema>;
export type PlatformTenantQuery = z.infer<typeof platformTenantQuerySchema>;
export type PlatformTenantSection = z.infer<typeof platformTenantSectionSchema>;

export function platformTenantSectionFor(params: PlatformTenantParams, query: PlatformTenantQuery) {
  return platformTenantSectionSchema.refine((v) => {
    if (v.section !== query.section) return false;
    if (v.section === "overview" && v.result.data) return v.result.data.id === params.tenantId;
    if (v.section === "contracts" && query.section === "contracts" && v.result.data)
      return v.result.data.items.length <= query.limit;
    return true;
  });
}

export const platformCaseParamsSchema = z.object({ caseId: id, learnerId: id }).strict();
export const platformCaseQuerySchema = z
  .object({
    state: z.enum(["open", "recent"]).default("open"),
    cursor: pageCursor.optional(),
    limit: pageLimit(25, 50),
  })
  .strict();
export const platformCaseContextSchema = pageEnvelope(
  z
    .object({
      caseRef: id,
      status: z.enum(["open", "in_progress", "escalated", "resolved", "closed"]),
      priority: z.enum(["low", "normal", "high", "urgent"]),
      updatedAt: instant,
    })
    .strict(),
  50,
);

export type PlatformCaseParams = z.infer<typeof platformCaseParamsSchema>;
export type PlatformCaseQuery = z.infer<typeof platformCaseQuerySchema>;
export type PlatformCaseContext = z.infer<typeof platformCaseContextSchema>;
