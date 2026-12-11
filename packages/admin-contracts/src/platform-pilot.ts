/** B10d. The order is mandatory for conversion and never accepted on termination. */
import { z } from "zod";
import { platformEnvelope, instant } from "./platform-source.js";
import { Uid, Revision, Justification } from "./platform-operation.js";

export const platformPilotParamsSchema = z.object({ tenantId: Uid }).strict();
export const platformPilotStateSchema = platformEnvelope(
  z
    .object({
      subscriptionId: Uid,
      version: Revision,
      expiresAt: instant.nullable(),
      state: z.enum(["active", "expired", "converted", "ended"]),
    })
    .strict(),
);
export const platformPilotDecisionSchema = z.discriminatedUnion("action", [
  z
    .object({ action: z.literal("convert"), subscriptionId: Uid, orderId: Uid, reason: Justification })
    .strict(),
  z.object({ action: z.literal("end"), subscriptionId: Uid, reason: Justification }).strict(),
]);

export type PlatformPilotParams = z.infer<typeof platformPilotParamsSchema>;
export type PlatformPilotState = z.infer<typeof platformPilotStateSchema>;
export type PlatformPilotDecision = z.infer<typeof platformPilotDecisionSchema>;
