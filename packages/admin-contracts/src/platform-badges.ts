/** B8. Omit forbidden keys and withhold unread totals on any upstream failure. */
import { z } from "zod";
import { platformEnvelope, quantity } from "./platform-source.js";

export const platformBadgeQuerySchema = z.object({}).strict();
export const platformBadgeCountSchema = platformEnvelope(
  z.object({ count: quantity }).strict(),
  (v) => v.count === 0,
);
export const platformBadgeResponseSchema = z
  .object({
    notificationsUnread: platformBadgeCountSchema.refine((v) => v.state !== "partial").optional(),
    jobsFailed: platformBadgeCountSchema.optional(),
    supportEscalated: platformBadgeCountSchema.optional(),
    securityOpen: platformBadgeCountSchema.optional(),
  })
  .strict();

export type PlatformBadgeQuery = z.infer<typeof platformBadgeQuerySchema>;
export type PlatformBadgeCount = z.infer<typeof platformBadgeCountSchema>;
export type PlatformBadgeResponse = z.infer<typeof platformBadgeResponseSchema>;

/** Pass only keys that survived both console and source permission checks. */
export function platformBadgeResponseFor(allowed: readonly (keyof PlatformBadgeResponse)[]) {
  const keys = new Set<string>(allowed);
  return platformBadgeResponseSchema.refine((v) => Object.keys(v).every((key) => keys.has(key)));
}
