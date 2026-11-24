/**
 * Idempotent parent in-app notification insert.
 *
 * billing-svc's outbox delivers events at-least-once, so every handler that
 * writes a dashboard notification must tolerate redelivery without stacking
 * duplicates. `parent_in_app_notifications` has no dedupe column (and adding
 * one is a migration), so the guard rides on data the row already stores: the
 * event's stable natural key (the same key used as the email-outbox
 * dedupeKey) is appended to the row's link as an `evt=<key>` query marker,
 * and the insert is a single INSERT … SELECT … WHERE NOT EXISTS keyed on
 * (parent_id, template, marker). One statement — no read-then-write race
 * between concurrent redeliveries.
 *
 * When the event carries no link at all (dev without APP_BASE_URL), the guard
 * falls back to (parent_id, template, title), which still collapses straight
 * redeliveries.
 */
import { sql } from "drizzle-orm";
import { pushToUser } from "./device-tokens.js";

interface ExecuteCapableDb {
  execute: (q: ReturnType<typeof sql>) => Promise<unknown>;
}

export interface InsertParentInAppOnceInput {
  parentId: string;
  learnerId?: string | null;
  category: string;
  /** Same template id as the email renderer, matching the existing rows. */
  template: string;
  title: string;
  body: string;
  /** Base dashboard link; the event marker is appended as `evt=<key>`. */
  link?: string | null;
  /** Stable per-event key, e.g. "payment_failed:in_123". */
  eventKey: string;
  /**
   * Localizable parameters for clients that recognize `template`
   * (docs/onboarding/part-b-frontend-requests.md item 1); `title`/`body`
   * stay the English fallbacks.
   */
  params?: Record<string, string> | null;
  /**
   * Mirror the in-app row to the user's devices as push (default true). The
   * learner's own "Discovery is ready" card is IN-APP ONLY (BD-1 item 6) —
   * a child never gets a push for it — so that caller passes false.
   */
  push?: boolean;
  /** Use the original authenticated path for parsers that reject the internal event marker. */
  pushWithoutEventMarker?: boolean;
}

/** URL- and LIKE-safe marker form of the event key
 *  ("payment_failed:in_123" → "evt=payment_failed-in_123"). */
export function eventMarker(eventKey: string): string {
  return `evt=${eventKey.replace(/[^A-Za-z0-9_.-]+/g, "-")}`;
}

export async function insertParentInAppNotificationOnce(
  db: ExecuteCapableDb,
  input: InsertParentInAppOnceInput,
): Promise<{ inserted: boolean }> {
  const marker = eventMarker(input.eventKey);
  // Append the marker without ever truncating it (the column caps at 1024).
  const baseLink = input.link ? input.link.slice(0, 1024 - marker.length - 1) : null;
  const link = baseLink ? `${baseLink}${baseLink.includes("?") ? "&" : "?"}${marker}` : null;
  const title = input.title.slice(0, 255);
  const body = input.body.slice(0, 4000);
  const learnerId = input.learnerId ?? null;

  const params = input.params && Object.keys(input.params).length > 0 ? JSON.stringify(input.params) : null;

  const result = await db.execute(sql`
    INSERT INTO parent_in_app_notifications
      (parent_id, learner_id, category, template, title, body, link, params)
    SELECT ${input.parentId}::uuid, ${learnerId}::uuid, ${input.category}, ${input.template},
           ${title}, ${body}, ${link}, ${params}::jsonb
    WHERE NOT EXISTS (
      SELECT 1 FROM parent_in_app_notifications
      WHERE parent_id = ${input.parentId}::uuid
        AND template = ${input.template}
        AND (
          (link IS NOT NULL AND position(${marker} in link) > 0)
          OR (${link}::text IS NULL AND title = ${title})
        )
    )
    RETURNING id
  `);
  const rows = Array.isArray(result)
    ? result
    : (((result as { rows?: unknown[] })?.rows ?? []) as unknown[]);
  const inserted = rows.length > 0;
  const notificationId = ((rows[0] as { id?: string } | undefined)?.id ?? null) as string | null;

  // Device mirror: every in-app notification written through this helper also
  // reaches the user's registered devices as push — the SAME chokepoint
  // pattern as routes/notifications.ts's create endpoint, so billing/outbox
  // events no longer bypass push. Mirrored ONLY when the row was actually
  // inserted: the idempotent insert above already collapses at-least-once
  // redeliveries, so a redelivered event can never double-push. Best-effort —
  // push failures must never fail the durable in-app write.
  if (inserted && input.push !== false) {
    await pushToUser(db as unknown as Parameters<typeof pushToUser>[0], input.parentId, {
      title,
      body,
      data: {
        category: input.category,
        template: input.template,
        ...(link ? { link: input.pushWithoutEventMarker ? input.link ?? link : link } : {}),
        ...(learnerId ? { learnerId } : {}),
        // The tap handler dedupes by notificationId for the process lifetime
        // and compares recipientUserId with the signed-in subject after a
        // sign-in handoff, so a held link never opens on the wrong account.
        ...(notificationId ? { notificationId } : {}),
        recipientUserId: input.parentId,
      },
    });
  }
  return { inserted };
}

