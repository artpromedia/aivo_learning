#!/usr/bin/env tsx
/**
 * C12 — idempotent backfill: historical public-intake receipts → sales queue.
 *
 * Maps every `contact_submissions` row of type demo_request / partner_enquiry
 * that has no `lead_submissions` row yet onto exactly one canonical lead
 * (type discovery / partner, keyed by contact_submission_id) and fills a
 * missing visitor reference from the row id — the same derivation the live
 * intake uses. Rows that already map are skipped, so the script is safe to
 * rerun (the second run reports created: 0). Nothing is dropped and no
 * historical contact is duplicated: contact / newsletter rows are not sales
 * enquiries and are left alone.
 *
 * Legacy receipts (written before migration 0286) also get their
 * request_fingerprint derived from the stored payload, so a later replay under
 * their idempotency key is compared honestly (same payload → original
 * reference; edited payload → 409).
 *
 * Historical leads get NO CRM handoff unless --handoff is passed (an
 * operator can also replay one lead at a time via
 * POST /api/admin-svc/leads/:id/handoff/retry).
 *
 * DEPLOY ORDER (defence in depth, not the fix): roll out admin-svc before
 * comms-svc. A comms-svc that already writes lead.handoff.requested rows
 * while an OLDER admin-svc still drains them gets those rows dead-lettered
 * at once (unknown event type) without a lead outcome; the upgraded
 * admin-svc heals such leads on its first drain cycle
 * (reconcileLeadHandoffMirrors), the queue views read the outbox state
 * through, and POST /leads/:id/handoff/retry replays them — so nothing is
 * lost either way, but the right order avoids the detour.
 *
 * After a ROLLBACK of 0286 (down + up) do not run this first: restore the
 * binding / owner / handoff columns from the JSONL export db:migrate:down
 * wrote (see drizzle/down/0286_c12_lead_intake_handoff.down.sql). The
 * backfill re-binds an unbound lead that matches a receipt (same lead type,
 * email, created_at) instead of minting a second one, and reports an
 * ambiguous match as skipped.
 *
 * Usage:
 *   DATABASE_URL=postgres://... pnpm --filter @aivo/admin-svc exec tsx scripts/backfill-intake-leads.ts [--dry-run] [--handoff] [--batch=200]
 */
import { backfillIntakeLeads, closeDb, contactSubmissions, createDb, leadSubmissions } from "@aivo/db";
import { and, eq, isNull, sql } from "drizzle-orm";

const args = new Set(process.argv.slice(2));
const dryRun = args.has("--dry-run");
const enqueueHandoff = args.has("--handoff");
const batchArg = [...args].find((a) => a.startsWith("--batch="));
const batchSize = batchArg ? Math.max(1, Number.parseInt(batchArg.slice("--batch=".length), 10) || 200) : 200;

async function main(): Promise<void> {
  const url = process.env.DATABASE_URL;
  if (!url) throw new Error("DATABASE_URL is required");
  const db = createDb(url);
  try {
    const [pending] = await db
      .select({ n: sql<number>`count(*)` })
      .from(contactSubmissions)
      .leftJoin(leadSubmissions, eq(leadSubmissions.contactSubmissionId, contactSubmissions.id))
      .where(
        and(
          sql`${contactSubmissions.type} IN ('demo_request', 'partner_enquiry')`,
          isNull(leadSubmissions.id),
        ),
      );
    const unmapped = Number(pending?.n ?? 0);
    console.log(`[backfill-intake-leads] unmapped intake receipts: ${unmapped}${dryRun ? " (dry run — no writes)" : ""}`);
    if (dryRun) return;
    const result = await backfillIntakeLeads(db, {
      batchSize,
      enqueueHandoff,
      log: (o, m) => console.log(m ?? "", JSON.stringify(o)),
    });
    console.log(
      `[backfill-intake-leads] done: scanned=${result.scanned} created=${result.created} rebound=${result.rebound} referencesFilled=${result.referencesFilled} fingerprintsFilled=${result.fingerprintsFilled} skipped=${result.skipped} handoff=${enqueueHandoff ? "enqueued" : "not_requested"}`,
    );
  } finally {
    await closeDb(db);
  }
}

main().catch((err) => {
  console.error("[backfill-intake-leads] failed:", err);
  process.exit(1);
});
