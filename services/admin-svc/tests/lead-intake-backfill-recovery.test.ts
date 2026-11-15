/**
 * C12 fix round 1 — the historical backfill under the two conditions the
 * verifier named:
 *
 *   1. a receipt written between migrations 0282 and 0286 (idempotency key,
 *      no request_fingerprint) gets its fingerprint PERSISTED on the receipt
 *      (derived from the stored payload) as well as on the lead, so the live
 *      replay check compares it like any other row; a rerun fills nothing;
 *   2. a ROLLBACK of 0286 (down + up) leaves every intake lead unbound
 *      (contact_submission_id NULL). Re-running the backfill must NOT mint a
 *      second lead per receipt: the receipt's own lead — same lead type,
 *      email and created_at — is re-bound instead (live-written leads share
 *      the receipt's transaction timestamp; backfilled leads carry a copy of
 *      it), and an ambiguous match (two unbound candidates) is skipped and
 *      reported, never guessed.
 *
 * Against the migrated database (skipped without DATABASE_URL).
 */
import { test } from "node:test";
import assert from "node:assert/strict";
import crypto from "node:crypto";
import { and, eq, inArray, isNull } from "drizzle-orm";
import {
  adaptiveEventOutbox,
  backfillIntakeLeads,
  closeDb,
  contactSubmissions,
  createDb,
  intakeRequestFingerprint,
  leadHandoffIdempotencyKey,
  leadSubmissions,
  recordIntakeLead,
} from "@aivo/db";

const url = process.env.DATABASE_URL;
const SKIP = !url;

const legacyReceipt = (run: string, tag: string, over: Record<string, unknown> = {}) => ({
  id: crypto.randomUUID(),
  type: "demo_request",
  name: "Legacy Visitor",
  email: `bf-${run}-${tag}@district.test`,
  company: "Old District",
  role: "district",
  message: "original scope",
  source: "discovery_page",
  idempotencyKey: `${run}-${tag}-${crypto.randomUUID()}`,
  ...over,
});

/** What `db:migrate:down` + re-apply of 0286 leaves behind for one lead + its receipt. */
async function simulateRollback(db: ReturnType<typeof createDb>, leadId: string, contactId: string) {
  await db
    .update(leadSubmissions)
    .set({
      contactSubmissionId: null,
      reference: null,
      requestFingerprint: null,
      ownerId: null,
      ownerEmail: null,
      assignedAt: null,
      handoffStatus: "not_requested",
      handoffAttempts: 0,
      handoffLastError: null,
      handoffLastAttemptAt: null,
      handoffDeliveredAt: null,
    })
    .where(eq(leadSubmissions.id, leadId));
  await db.update(contactSubmissions).set({ requestFingerprint: null }).where(eq(contactSubmissions.id, contactId));
}

test("C12 backfill: a legacy receipt gets its request_fingerprint persisted (and a rerun fills nothing)", { skip: SKIP }, async () => {
  const db = createDb(url!);
  const run = crypto.randomUUID().slice(0, 8);
  const receipt = legacyReceipt(run, "legacy", { reference: null });
  // T3: every pass is scoped to this run's receipts, so a receipt another
  // suite (or a killed run) left on a shared database is neither rewritten
  // nor counted. `foreign` stands in for one: it is never passed in scope.
  const foreign = legacyReceipt(run, "foreign", { reference: null });
  const contactIds = [receipt.id];
  const leadIds: string[] = [];
  try {
    await db.insert(contactSubmissions).values([receipt, foreign]);
    const first = await backfillIntakeLeads(db, { batchSize: 10, contactSubmissionIds: contactIds });
    const [row] = await db.select().from(contactSubmissions).where(eq(contactSubmissions.id, receipt.id));
    const [lead] = await db.select().from(leadSubmissions).where(eq(leadSubmissions.contactSubmissionId, receipt.id));
    assert.ok(lead, "one lead");
    leadIds.push(lead!.id);
    const expected = intakeRequestFingerprint({ type: "demo_request", ...receipt });
    assert.equal(row!.requestFingerprint, expected, "the receipt now carries the fingerprint its stored payload implies");
    assert.equal(lead!.requestFingerprint, expected, "the lead carries the same one");
    assert.equal(row!.reference, `AIVO-${receipt.id.slice(0, 8).toUpperCase()}`);
    assert.equal(lead!.reference, row!.reference);
    assert.ok(first.fingerprintsFilled >= 1 && first.referencesFilled >= 1 && first.created >= 1, JSON.stringify(first));

    const rerun = await backfillIntakeLeads(db, { batchSize: 10, contactSubmissionIds: contactIds });
    assert.equal(rerun.created, 0);
    assert.equal(rerun.rebound, 0);
    const mine = await db.select({ id: leadSubmissions.id }).from(leadSubmissions).where(eq(leadSubmissions.email, receipt.email));
    assert.equal(mine.length, 1, "still exactly one lead");

    const [untouched] = await db.select().from(contactSubmissions).where(eq(contactSubmissions.id, foreign.id));
    assert.equal(untouched!.requestFingerprint, null, "a receipt outside the scope is not rewritten");
    assert.equal(untouched!.reference, null);
    const foreignLeads = await db.select({ id: leadSubmissions.id }).from(leadSubmissions).where(eq(leadSubmissions.email, foreign.email));
    for (const l of foreignLeads) leadIds.push(l.id);
    assert.equal(foreignLeads.length, 0, "and gets no lead");
  } finally {
    if (leadIds.length > 0) {
      await db.delete(adaptiveEventOutbox).where(inArray(adaptiveEventOutbox.idempotencyKey, leadIds.map(leadHandoffIdempotencyKey)));
      await db.delete(leadSubmissions).where(inArray(leadSubmissions.id, leadIds));
    }
    await db.delete(contactSubmissions).where(inArray(contactSubmissions.id, [...contactIds, foreign.id]));
    await closeDb(db);
  }
});

test("C12 backfill after a rollback of 0286: re-binds each receipt's own unbound lead, never a second one; ambiguity is skipped", { skip: SKIP }, async () => {
  const db = createDb(url!);
  const run = crypto.randomUUID().slice(0, 8);
  const contactIds: string[] = [];
  const leadIds: string[] = [];
  const leadsFor = (email: string) => db.select().from(leadSubmissions).where(eq(leadSubmissions.email, email));
  try {
    // (a) A lead written by the LIVE intake (both rows stamped with the transaction time).
    const live = await recordIntakeLead(db, {
      type: "partner_enquiry",
      name: "Live Partner",
      email: `bf-${run}-live@partner.test`,
      company: "Tutor Co",
      role: "partner",
      message: "resell",
      idempotencyKey: `${run}-live-${crypto.randomUUID()}`,
    });
    assert.equal(live.outcome, "created");
    contactIds.push(live.contactSubmissionId);
    leadIds.push(live.leadId);

    // (b) A lead the backfill itself minted (created_at copied from the receipt).
    const legacy = legacyReceipt(run, "bfilled");
    contactIds.push(legacy.id);
    await db.insert(contactSubmissions).values(legacy);
    const seed = await backfillIntakeLeads(db, { batchSize: 10, contactSubmissionIds: contactIds });
    assert.ok(seed.created >= 1, JSON.stringify(seed));
    const [backfilled] = await db.select().from(leadSubmissions).where(eq(leadSubmissions.contactSubmissionId, legacy.id));
    assert.ok(backfilled);
    leadIds.push(backfilled!.id);

    // (c) A receipt whose lead exists twice unbound (an operator duplicated it by hand): ambiguous.
    const twin = legacyReceipt(run, "twin");
    contactIds.push(twin.id);
    await db.insert(contactSubmissions).values(twin);
    const [twinReceipt] = await db.select({ createdAt: contactSubmissions.createdAt }).from(contactSubmissions).where(eq(contactSubmissions.id, twin.id));
    const twinRows = await db
      .insert(leadSubmissions)
      .values(
        [1, 2].map(() => ({
          type: "discovery",
          name: twin.name,
          email: twin.email,
          source: "website",
          createdAt: twinReceipt!.createdAt,
        })),
      )
      .returning({ id: leadSubmissions.id });
    for (const t of twinRows) leadIds.push(t.id);

    // The rollback: every binding, owner and handoff column gone; fingerprints gone.
    await simulateRollback(db, live.leadId, live.contactSubmissionId);
    await simulateRollback(db, backfilled!.id, legacy.id);
    await db.update(contactSubmissions).set({ requestFingerprint: null }).where(eq(contactSubmissions.id, twin.id));
    assert.equal((await leadsFor(`bf-${run}-live@partner.test`)).length, 1, "one unbound lead survives the rollback");

    const recovery = await backfillIntakeLeads(db, { batchSize: 1, contactSubmissionIds: contactIds });
    assert.equal(recovery.rebound, 2, `both surviving leads re-bound: ${JSON.stringify(recovery)}`);
    assert.equal(recovery.created, 0, `no second lead for any receipt: ${JSON.stringify(recovery)}`);
    assert.equal(recovery.skipped, 1, `the ambiguous receipt is skipped: ${JSON.stringify(recovery)}`);

    const liveLeads = await leadsFor(`bf-${run}-live@partner.test`);
    assert.equal(liveLeads.length, 1, "the live lead was re-bound, not duplicated");
    assert.equal(liveLeads[0]!.id, live.leadId);
    assert.equal(liveLeads[0]!.contactSubmissionId, live.contactSubmissionId);
    assert.equal(liveLeads[0]!.reference, live.reference, "the visitor's reference is back on the queue row");
    assert.equal(liveLeads[0]!.requestFingerprint, (await db.select().from(contactSubmissions).where(eq(contactSubmissions.id, live.contactSubmissionId)))[0]!.requestFingerprint);

    const bfLeads = await leadsFor(legacy.email);
    assert.equal(bfLeads.length, 1, "the backfilled lead was re-bound, not duplicated");
    assert.equal(bfLeads[0]!.id, backfilled!.id);
    assert.equal(bfLeads[0]!.contactSubmissionId, legacy.id);

    const twins = await db
      .select({ id: leadSubmissions.id })
      .from(leadSubmissions)
      .where(and(eq(leadSubmissions.email, twin.email), isNull(leadSubmissions.contactSubmissionId)));
    assert.equal(twins.length, 2, "an ambiguous match binds nothing and creates nothing");
    assert.equal((await leadsFor(twin.email)).length, 2);

    // Rerun: nothing more to do (the ambiguous receipt is reported again, not resolved by guessing).
    const again = await backfillIntakeLeads(db, { batchSize: 10, contactSubmissionIds: contactIds });
    assert.equal(again.created, 0);
    assert.equal(again.rebound, 0);
    assert.equal(again.skipped, 1);
  } finally {
    if (leadIds.length > 0) {
      await db.delete(adaptiveEventOutbox).where(inArray(adaptiveEventOutbox.idempotencyKey, leadIds.map(leadHandoffIdempotencyKey)));
      await db.delete(leadSubmissions).where(inArray(leadSubmissions.id, leadIds));
    }
    if (contactIds.length > 0) await db.delete(contactSubmissions).where(inArray(contactSubmissions.id, contactIds));
    await closeDb(db);
  }
});
