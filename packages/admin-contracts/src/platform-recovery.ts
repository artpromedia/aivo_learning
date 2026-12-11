/** B10e. Contacts and message text are resolved by the billing owner. */
import { z } from "zod";
import { platformEnvelope, instant } from "./platform-source.js";
import { Uid, Revision, Justification } from "./platform-operation.js";

export const platformRecoveryParamsSchema = z.object({ tenantId: Uid, subscriptionId: Uid }).strict();
export const platformRecoveryStateSchema = platformEnvelope(
  z
    .object({
      version: Revision,
      draftId: Uid.nullable(),
      template: Revision.nullable(),
      state: z.enum(["eligible", "draft", "queued", "sent", "delivered", "failed", "ineligible"]),
      deliveryAt: instant.nullable(),
    })
    .strict()
    .refine(
      (v) =>
        (v.state === "delivered") === (v.deliveryAt !== null) &&
        (v.state !== "draft" || (!!v.template && !!v.draftId)),
    ),
).refine((v) => !v.data?.deliveryAt || Date.parse(v.data.deliveryAt) <= Date.parse(v.readAt));
export const platformRecoveryCommandSchema = z.discriminatedUnion("action", [
  z.object({ action: z.literal("draft"), template: Revision, reason: Justification }).strict(),
  z.object({ action: z.literal("send"), draftId: Uid, reason: Justification }).strict(),
]);

export type PlatformRecoveryParams = z.infer<typeof platformRecoveryParamsSchema>;
export type PlatformRecoveryState = z.infer<typeof platformRecoveryStateSchema>;
export type PlatformRecoveryCommand = z.infer<typeof platformRecoveryCommandSchema>;
