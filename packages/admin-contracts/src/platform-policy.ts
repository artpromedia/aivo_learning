/** B10b. Planner and ranker attest independently. */
import { z } from "zod";
import { instant, platformEnvelope } from "./platform-source.js";

export const platformPolicyQuerySchema = z.object({}).strict();
export const platformPolicyStatusSchema = platformEnvelope(
  z
    .object({
      revision: z.string().regex(/^[A-Za-z0-9._-]{1,96}$/),
      mode: z.enum(["serving", "shadow", "disabled"]),
      verifiedAt: instant,
      decision: z.enum(["clear", "hold", "blocked"]),
    })
    .strict(),
).refine((v) => !v.data || Date.parse(v.data.verifiedAt) <= Date.parse(v.readAt));
export const platformPolicyResponseSchema = z
  .object({ planner: platformPolicyStatusSchema, ranker: platformPolicyStatusSchema })
  .strict();

export type PlatformPolicyQuery = z.infer<typeof platformPolicyQuerySchema>;
export type PlatformPolicyStatus = z.infer<typeof platformPolicyStatusSchema>;
export type PlatformPolicyResponse = z.infer<typeof platformPolicyResponseSchema>;
