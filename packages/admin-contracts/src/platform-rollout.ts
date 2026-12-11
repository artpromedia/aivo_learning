/** B10f. Separate a proposal from a reviewed transition and a verified observation. */
import { z } from "zod";
import { platformEnvelope, instant } from "./platform-source.js";
import { Uid, Revision, Justification } from "./platform-operation.js";

export const platformFlagParamsSchema = z
  .object({ key: z.string().regex(/^[A-Za-z][A-Za-z0-9_]{0,95}$/) })
  .strict();
const Percent = z.number().int().min(0).max(100);
export const platformFlagStateSchema = platformEnvelope(
  z
    .object({
      version: Revision,
      enabled: z.boolean(),
      share: Percent,
      observedShare: Percent.nullable(),
      verifiedAt: instant.nullable(),
      state: z.enum(["pending", "applying", "verified", "blocked", "rolled_back"]),
      history: z
        .array(
          z
            .object({ version: Revision, share: Percent, appliedAt: instant, verifiedAt: instant.nullable() })
            .strict(),
        )
        .max(20),
      truncated: z.boolean(),
    })
    .strict()
    .refine((v) => v.state !== "verified" || (!!v.verifiedAt && v.observedShare === v.share)),
).refine(({ data, readAt, state }) => {
  if (!data) return true;
  if (data.truncated && state !== "partial") return false;
  const readTime = Date.parse(readAt);
  if (data.verifiedAt && Date.parse(data.verifiedAt) > readTime) return false;
  return data.history.every(({ appliedAt, verifiedAt }) => {
    const applied = Date.parse(appliedAt);
    return (
      applied <= readTime &&
      (!verifiedAt || (Date.parse(verifiedAt) >= applied && Date.parse(verifiedAt) <= readTime))
    );
  });
});
export const platformFlagIntentSchema = z.discriminatedUnion("action", [
  z
    .object({
      action: z.literal("propose"),
      enabled: z.boolean(),
      percent: Percent,
      changeRef: Revision,
      reason: Justification,
    })
    .strict(),
  z
    .object({ action: z.literal("advance"), approvalId: Uid, digest: Revision, reason: Justification })
    .strict(),
  z
    .object({
      action: z.literal("rollback"),
      approvalId: Uid,
      restoreVersion: Revision,
      digest: Revision,
      reason: Justification,
    })
    .strict(),
]);

export type PlatformFlagParams = z.infer<typeof platformFlagParamsSchema>;
export type PlatformFlagState = z.infer<typeof platformFlagStateSchema>;
export type PlatformFlagIntent = z.infer<typeof platformFlagIntentSchema>;
