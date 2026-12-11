/** B10g. A case-bound status projection can never carry a token or confer writes. */
import { z } from "zod";
import { platformEnvelope, instant, pageCursor, pageLimit, pageEnvelope } from "./platform-source.js";
import { Uid, Justification, platformOperationEvidenceSchema } from "./platform-operation.js";

export const platformCasePathSchema = z.object({ caseId: Uid }).strict();
export const platformSessionPathSchema = z.object({ sessionId: Uid }).strict();
export const platformStartViewSchema = z.object({ consentRequestId: Uid, reason: Justification }).strict();
export const platformViewProjectionSchema = platformEnvelope(
  z
    .object({
      caseRef: Uid,
      expiresAt: instant,
      mode: z.literal("read_only"),
      state: z.enum(["active", "ended", "expired", "revoked"]),
    })
    .strict(),
).refine((v) => v.data?.state !== "active" || Date.parse(v.data.expiresAt) > Date.parse(v.readAt));
export const platformReceiptPageSchema = z
  .object({
    limit: pageLimit(10, 25),
    cursor: pageCursor.optional(),
  })
  .strict();
export const platformCaseReceiptsSchema = pageEnvelope(platformOperationEvidenceSchema, 25);

export type PlatformCasePath = z.infer<typeof platformCasePathSchema>;
export type PlatformSessionPath = z.infer<typeof platformSessionPathSchema>;
export type PlatformStartView = z.infer<typeof platformStartViewSchema>;
export type PlatformViewProjection = z.infer<typeof platformViewProjectionSchema>;
export type PlatformReceiptPage = z.infer<typeof platformReceiptPageSchema>;
export type PlatformCaseReceipts = z.infer<typeof platformCaseReceiptsSchema>;
