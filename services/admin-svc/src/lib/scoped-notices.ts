import { sql, type SQL } from "drizzle-orm";
import {
  platformNoticeSchema,
  type PlatformNotificationQuery,
  type PlatformNotice,
} from "@aivo/admin-contracts";

/** Only an already-authorized source can be selected. The same predicate drives
 * both pages and the unread badge. No free text is selected into either result. */
export type NoticeSource = "incidents" | "audit";
export interface NoticeDb {
  execute(query: SQL): PromiseLike<unknown>;
}
export type NoticePosition = {
  snapshot: string;
  after?: { at: string; ref: string };
};

export async function noticeRows(db: NoticeDb, query: SQL): Promise<unknown[]> {
  const data = await db.execute(query);
  const rows = Array.isArray(data) ? data : (data as { rows?: unknown[] })?.rows;
  if (!Array.isArray(rows)) throw new Error("invalid_owner_read");
  return rows;
}

function visible(source: NoticeSource, actorId: string, snapshot: string) {
  // Timestamp columns are UTC without timezone. Match the millisecond precision
  // of the wire cursor and use a deterministic binary tie-breaker.
  const events =
    source === "incidents"
      ? sql`
    SELECT 'inc_' || id::text AS ref, date_trunc('milliseconds', detected_at) AS stamp,
      CASE WHEN lower(severity) IN ('sev1','sev2','critical','high') THEN 'danger' ELSE 'warn' END AS tone,
      false AS default_read
    FROM security_incidents
    WHERE status NOT IN ('resolved','post_mortem') AND detected_at <= ${snapshot}::timestamp
  `
      : sql`
    SELECT 'aud_' || id::text AS ref, date_trunc('milliseconds', created_at) AS stamp,
      CASE WHEN risky THEN 'warn' ELSE 'info' END AS tone, NOT risky AS default_read
    FROM (
      SELECT id,created_at,action ~* 'suspend|delete|impersonat|reactivate|feature_flag|reset' AS risky
      FROM admin_audit_log WHERE created_at <= ${snapshot}::timestamp
      AND action NOT LIKE 'operator.notification.%'
      AND action NOT IN ('platform.notifications.read','platform.workspace_badges.read')
    ) AS audit_events
  `;
  return sql`SELECT e.ref COLLATE "C" AS ref, e.stamp, e.tone,
    CASE WHEN r.operator_id IS NULL THEN e.default_read ELSE r.read_at IS NOT NULL END AS seen
    FROM (${events}) AS e
    LEFT JOIN platform_operator_notification_reads AS r
      ON r.operator_id=${actorId}::uuid AND r.notification_id=e.ref
    WHERE r.dismissed_at IS NULL`;
}

export async function noticePage(
  db: NoticeDb,
  source: NoticeSource,
  actorId: string,
  query: PlatformNotificationQuery,
  position: NoticePosition,
): Promise<PlatformNotice[]> {
  const { snapshot, after } = position;
  const rows = await noticeRows(
    db,
    sql`
    SELECT ref, to_char(stamp,'YYYY-MM-DD"T"HH24:MI:SS.MS"Z"') AS at,tone, seen AS "read"
    FROM (${visible(source, actorId, snapshot)}) AS notices
    WHERE true
    ${query.filter === "unread" ? sql`AND NOT seen` : sql``}
    ${query.tone ? sql`AND tone=${query.tone}` : sql``}
    ${after ? sql`AND (stamp,ref)<(${after.at}::timestamp,${after.ref}::text COLLATE "C")` : sql``}
    ORDER BY stamp DESC,ref DESC LIMIT ${query.limit + 1}
  `,
  );
  return rows.map((row) => {
    const value = platformNoticeSchema.parse({
      ...(row as Record<string, unknown>),
      messageKey: source === "audit" ? "audit.review" : "incident.open",
      // Neither existing console supports an exact, filtered event drill-in.
      target: null,
    });
    if (
      value.at > snapshot ||
      (query.filter === "unread" && value.read) ||
      (query.tone && value.tone !== query.tone)
    )
      throw new Error("invalid_projection");
    return value;
  });
}

export async function exactCount(db: NoticeDb, statement: SQL) {
  const rows = await noticeRows(db, statement);
  const count = (rows[0] as { count?: number } | undefined)?.count;
  if (rows.length !== 1 || typeof count !== "number" || !Number.isSafeInteger(count) || count < 0)
    throw new Error("invalid_count");
  return count;
}

export function unreadNotices(db: NoticeDb, source: NoticeSource, actorId: string, snapshot: string) {
  return exactCount(
    db,
    sql`SELECT count(*)::int AS count FROM (${visible(source, actorId, snapshot)}) AS notices WHERE NOT seen`,
  );
}
