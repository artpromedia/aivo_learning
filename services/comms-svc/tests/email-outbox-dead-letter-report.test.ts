/**
 * "comms dead letters" (owner accepted the recommended default on
 * 2026-11-15): a dead-lettered email outside the safety categories pages
 * nobody; the daily comms.email-outbox-retention run counts the rows that
 * dead-lettered in the 24 hours before it (per tag) and writes them in its
 * daily report line, `comms.email_outbox.daily_report`. comms-svc has no
 * ops digest; that daily run is the nearest existing daily ops report.
 *
 * Real Postgres (skipped without DATABASE_URL). The clock is controlled: the
 * run is given a fixed `now` in the past and each row's failed_at is set
 * relative to it, so rows other test files write today never fall inside
 * the window. Everything runs in a transaction that is rolled back.
 */
import { test } from "node:test";
import assert from "node:assert/strict";
import crypto from "node:crypto";

const url = process.env.DATABASE_URL;
const SKIP = !url;
const RUN = crypto.randomBytes(4).toString("hex");

class Rollback extends Error {}

test("the daily run counts non-safety dead letters of the last 24 h per tag, and logs them in one report line", { skip: SKIP }, async () => {
  const { createDb } = await import("@aivo/db");
  const { sql } = await import("drizzle-orm");
  const { runEmailOutboxRetentionOnce, countNonSafetyDeadLetters } = await import("../src/lib/email-outbox-retention.js");
  const { commsRouteLog } = await import("../src/lib/route-log.js");
  const db: any = createDb(url!);
  const now = new Date("2024-03-10T06:00:00.000Z");
  const hours = (h: number) => new Date(now.getTime() + h * 3_600_000).toISOString();
  const seed = [
    // counted: non-safety, dead-lettered inside [now - 24 h, now)
    { label: "reset-2h", status: "dead_letter", tag: "password_reset", failed: hours(-2) },
    { label: "reset-23h", status: "dead_letter", tag: "password_reset", failed: hours(-23.9) },
    { label: "report-1h", status: "dead_letter", tag: "progress_report", failed: hours(-1) },
    { label: "untagged-1h", status: "dead_letter", tag: null, failed: hours(-1) },
    // not counted
    { label: "reset-25h", status: "dead_letter", tag: "password_reset", failed: hours(-25) },
    { label: "reset-after", status: "dead_letter", tag: "password_reset", failed: hours(1) },
    { label: "failed-1h", status: "failed", tag: "password_reset", failed: hours(-1) },
    { label: "safety-alert-1h", status: "dead_letter", tag: "safety_alert", failed: hours(-1) },
    { label: "moderator-1h", status: "dead_letter", tag: "speech_buddy_safety", failed: hours(-1) },
    { label: "moderator-key-1h", status: "dead_letter", tag: null, failed: hours(-1), dedupe: `speech-buddy-safety:moderator:${RUN}` },
  ];
  const lines: Array<{ obj: any; msg: string }> = [];
  const saved = commsRouteLog.logger;
  commsRouteLog.logger = { ...saved, info: (obj: any, msg: string) => lines.push({ obj, msg }) } as any;
  let counted: any;
  try {
    await db.transaction(async (tx: any) => {
      // The window must be empty of anything but this test's rows.
      assert.deepEqual(await countNonSafetyDeadLetters(tx, now), { total: 0, byTag: {} });
      for (const s of seed) {
        await tx.execute(sql`
          INSERT INTO email_outbox (send_kind, to_email, subject, html_body, text_body, tag, dedupe_key, status,
                                    next_retry_at, created_at, updated_at, failed_at)
          VALUES ('raw', ${`dl-report-${s.label}-${RUN}@example.test`}, 'Subject', '<p>body</p>', 'body', ${s.tag},
                  ${(s as any).dedupe ?? null}, ${s.status}, '2999-01-01T00:00:00Z', ${s.failed}::timestamptz,
                  ${s.failed}::timestamptz, ${s.failed}::timestamptz)
        `);
      }
      counted = await countNonSafetyDeadLetters(tx, now);
      await runEmailOutboxRetentionOnce(tx, () => now);
      throw new Rollback();
    });
  } catch (err) {
    if (!(err instanceof Rollback)) throw err;
  } finally {
    commsRouteLog.logger = saved;
    await db.$client?.end?.();
  }

  assert.deepEqual(counted, { total: 4, byTag: { password_reset: 2, progress_report: 1, untagged: 1 } });
  const report = lines.filter((l) => l.msg === "comms.email_outbox.daily_report");
  assert.equal(report.length, 1, "one report line per run");
  assert.equal(report[0]!.obj.nonSafetyDeadLettered24h, 4);
  assert.deepEqual(report[0]!.obj.nonSafetyDeadLetteredByTag, { password_reset: 2, progress_report: 1, untagged: 1 });
  assert.equal(report[0]!.obj.windowStart, "2024-03-09T06:00:00.000Z");
  assert.equal(report[0]!.obj.windowEnd, "2024-03-10T06:00:00.000Z");
  assert.ok(!JSON.stringify(report[0]).includes("@example.test"), "no recipient address in the report line");
});
