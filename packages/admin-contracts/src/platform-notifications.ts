/** B10a. Each authorized source is independently readable. Omit ineligible sources. */
import { z } from "zod";
import { isSafeRecordId } from "./record-links.js";
import { instant, pageCursor, pageLimit, platformEnvelope } from "./platform-source.js";

const tone = z.enum(["danger", "warn", "info", "ok"]);
export const platformNotificationQuerySchema = z
  .object({
    filter: z.enum(["all", "unread"]).default("all"),
    tone: tone.optional(),
    cursor: pageCursor.optional(),
    limit: pageLimit(20, 50),
  })
  .strict();

export const platformNoticeSchema = z
  .object({
    ref: z.string().refine(isSafeRecordId),
    at: instant,
    tone,
    messageKey: z.enum(["incident.open", "audit.review"]),
    read: z.boolean(),
    target: z.enum(["security", "audit"]).nullable(),
  })
  .strict()
  .refine((v) => v.target === null || v.target === (v.messageKey === "incident.open" ? "security" : "audit"));

function notices(key: PlatformNotice["messageKey"]) {
  return platformEnvelope(
    z
      .array(platformNoticeSchema)
      .max(50)
      .refine(
        (rows) =>
          rows.every((row) => row.messageKey === key) &&
          new Set(rows.map((row) => row.ref)).size === rows.length,
      ),
    (rows) => !rows.length,
  ).refine((v) => !v.data || v.data.every((row) => Date.parse(row.at) <= Date.parse(v.readAt)));
}
export const platformNotificationFeedSchema = z
  .object({
    incidents: notices("incident.open").optional(),
    audit: notices("audit.review").optional(),
    nextCursor: pageCursor.nullable(),
  })
  .strict()
  .refine((v) => {
    const total = (v.incidents?.data?.length ?? 0) + (v.audit?.data?.length ?? 0);
    return total <= 50 && (total > 0 || v.nextCursor === null);
  });

export type PlatformNotice = z.infer<typeof platformNoticeSchema>;
export type PlatformNotificationQuery = z.infer<typeof platformNotificationQuerySchema>;
export type PlatformNotificationFeed = z.infer<typeof platformNotificationFeedSchema>;

/** Bind decoding to the server's effective grants and parsed request. */
export function platformNotificationFeedFor(
  query: PlatformNotificationQuery,
  allowed: readonly ("incidents" | "audit")[],
) {
  return platformNotificationFeedSchema.refine((feed) => {
    if ((feed.incidents && !allowed.includes("incidents")) || (feed.audit && !allowed.includes("audit")))
      return false;
    const rows = [...(feed.incidents?.data ?? []), ...(feed.audit?.data ?? [])];
    return (
      rows.length <= query.limit &&
      rows.every(
        (row) => (query.filter !== "unread" || !row.read) && (!query.tone || row.tone === query.tone),
      )
    );
  });
}
