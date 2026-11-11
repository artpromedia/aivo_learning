/**
 * Adult instruments: a draft belongs to ONE actor in ONE role in ONE tenant,
 * and the sync outbox delivers the EXACT version that was submitted
 * (migration 0074).
 *
 * Before this the store keyed a draft on (learner, respondent) alone — a
 * person acting in two roles shared one row, and the lookup ignored the
 * tenant — and the outbox worker re-read the LIVE row at delivery time, so an
 * edit made after submitting changed what the queued version delivered, and
 * delivering version N marked the row "synced" with version N+1 still queued.
 *
 * Pinned guarantees:
 *   - one row per (tenant, learner, actor, role): two roles of one person, and
 *     two tenants, never read or overwrite each other's draft;
 *   - the outbox row holds the exact submitted snapshot and its hash; an edit
 *     after submit does not change what that version delivers;
 *   - a delivery acknowledges only its own version — the assessment is not
 *     "synced" while a newer submission is queued, and an older version's
 *     failure never overwrites the newer one's status;
 *   - a snapshot that no longer matches its hash is never delivered;
 *   - a row queued before 0074 (no snapshot) is still delivered from the live
 *     row; migration 0074 flags a legacy row submitted under another role;
 *   - the submit route returns a receipt naming the actor, role, tenant,
 *     version, instrument revision and the content hash that was queued.
 */
import { describe, it, expect, beforeAll, beforeEach, vi } from "vitest";
import { readFileSync } from "node:fs";
import os from "node:os";
import path from "node:path";

let currentCookie: string | undefined;
vi.mock("next/headers", () => ({
  cookies: async () => ({
    get: (name: string) => (name === "aivo_session" && currentCookie ? { value: currentCookie } : undefined),
  }),
  headers: async () => ({ get: () => null }),
}));

/** What the outbox worker handed to canonical delivery, in call order. */
const delivered: Array<{ clientAssessmentId: string; answers: Record<string, unknown>; respondentRole: string; respondentRelationship?: string | null; instrumentVersion?: string | null }> = [];
/** clientAssessmentIds whose delivery fails (non-retryable). */
const failing = new Set<string>();
vi.mock("../services/assessment/sync", async (importOriginal) => {
  const actual = await importOriginal<typeof import("../services/assessment/sync")>();
  return {
    ...actual,
    deliverAssessmentToCanonical: vi.fn(async (input: (typeof delivered)[number]) => {
      delivered.push({
        clientAssessmentId: input.clientAssessmentId,
        answers: structuredClone(input.answers),
        respondentRole: input.respondentRole,
        respondentRelationship: input.respondentRelationship,
        instrumentVersion: input.instrumentVersion,
      });
      return failing.has(input.clientAssessmentId)
        ? { delivered: false, retryable: false, reason: "refused_for_test" }
        : { delivered: true };
    }),
  };
});

type Store = typeof import("../services/assessment/store");
type Outbox = typeof import("../services/assessment/outbox");
let T: string;
let db: import("../db/client").Db;
let store: Store;
let outbox: Outbox;
let schema: typeof import("../db/schema");

beforeAll(async () => {
  process.env.PGLITE_DATA_DIR = path.join(os.tmpdir(), `aivo-submission-version-${Date.now()}-${Math.random().toString(36).slice(2)}`);
  const { getDb } = await import("../db/client");
  const { DEFAULT_TENANT_ID } = await import("../core/rbac");
  T = DEFAULT_TENANT_ID;
  db = await getDb();
  store = await import("../services/assessment/store");
  outbox = await import("../services/assessment/outbox");
  schema = await import("../db/schema");
  await db
    .insert(schema.learners)
    .values(["sv-a", "sv-b", "sv-c", "sv-d", "sv-e"].map((id) => ({ id, tenantId: T, firstName: "Kid", lastName: id, grade: "Grade 3", guardianIds: ["sv-parent"] })))
    .onConflictDoNothing();
}, 120_000);

beforeEach(() => {
  delivered.length = 0;
  failing.clear();
});

type Role = "parent" | "caregiver" | "teacher" | "therapist";
const actor = (id: string, role: Role, tenantId = T) => ({ id, role, tenantId });

/** Submit the actor's current draft exactly as the route does (snapshot in the same step). */
async function submit(a: ReturnType<typeof actor>, learnerId: string) {
  const row = (await store.markSubmitted(db, {
    tenantId: a.tenantId,
    respondentRole: a.role,
    learnerId,
    respondentId: a.id,
    relationship: a.role,
    instrumentVersion: "role-instrument/1.0.0",
  }))!;
  const queued = await outbox.enqueueAssessmentSync(db, {
    tenantId: a.tenantId,
    learnerId,
    assessmentId: row.id,
    respondentId: a.id,
    respondentRole: a.role,
    submissionVersion: row.submissionVersion,
    snapshot: {
      answers: (row.responses as Record<string, unknown>) ?? {},
      respondentRelationship: row.respondentRelationship ?? null,
      instrumentVersion: row.instrumentVersion ?? null,
      locale: row.locale ?? null,
    },
  });
  return { row, queued };
}
const assessmentRow = async (id: string) => {
  const { eq } = await import("drizzle-orm");
  const [row] = await db.select().from(schema.learnerAssessments).where(eq(schema.learnerAssessments.id, id));
  return row;
};
const outboxRows = async (assessmentId: string) => {
  const { eq, asc } = await import("drizzle-orm");
  return db.select().from(schema.assessmentSyncOutbox).where(eq(schema.assessmentSyncOutbox.assessmentId, assessmentId)).orderBy(asc(schema.assessmentSyncOutbox.submissionVersion));
};

describe("a draft belongs to one actor, in one role, in one tenant", () => {
  it("two roles of one person hold two rows that never read or overwrite each other", async () => {
    const asParent = actor("sv-dual", "parent");
    const asTeacher = actor("sv-dual", "teacher");
    await store.saveSection(db, asParent, "sv-a", "home", { note: "at home" });
    await store.saveSection(db, asTeacher, "sv-a", "classroom", { note: "in class" });

    const p = await store.getOrCreateAssessment(db, asParent, "sv-a");
    const t = await store.getOrCreateAssessment(db, asTeacher, "sv-a");
    expect(p.id).not.toBe(t.id);
    expect([p.respondentRole, t.respondentRole]).toEqual(["parent", "teacher"]);
    expect(p.answers).toEqual({ "home.note": "at home" });
    expect(t.answers).toEqual({ "classroom.note": "in class" });

    // Submitting one role's instrument leaves the other a draft, and queues
    // exactly that role's answers.
    const { row, queued } = await submit(asTeacher, "sv-a");
    expect(row.id).toBe(t.id);
    expect((await store.getOrCreateAssessment(db, asParent, "sv-a")).submitted).toBe(false);
    const [queuedRow] = await outboxRows(row.id);
    expect(queuedRow.respondentRole).toBe("teacher");
    expect((queuedRow.payload as { answers: unknown }).answers).toEqual({ "classroom.note": "in class" });
    expect(queuedRow.payloadHash).toBe(queued.payloadHash);
  });

  it("the same actor id in another tenant has its own row", async () => {
    const here = actor("sv-shared-id", "caregiver");
    const elsewhere = actor("sv-shared-id", "caregiver", "another-tenant");
    await store.saveSection(db, here, "sv-a", "home", { note: "tenant one" });
    const other = await store.getOrCreateAssessment(db, elsewhere, "sv-a");
    expect(other.answers).toEqual({});
    expect(other.id).not.toBe((await store.getOrCreateAssessment(db, here, "sv-a")).id);
  });
});

describe("the outbox delivers the exact submitted version", () => {
  it("an edit made after submitting does not change what the queued version delivers", async () => {
    const a = actor("sv-teacher-1", "teacher");
    await store.saveSection(db, a, "sv-b", "classroom", { note: "version one" });
    const { row, queued } = await submit(a, "sv-b");
    // The teacher keeps editing after submitting (an amendment in progress).
    await store.saveSection(db, a, "sv-b", "classroom", { note: "UNSUBMITTED EDIT" });
    await store.saveSection(db, a, "sv-b", "extra", { added: true });

    await outbox.processAssessmentOutbox(db, { limit: 20 });
    const sent = delivered.find((d) => d.clientAssessmentId === queued.clientAssessmentId)!;
    expect(sent.answers).toEqual({ "classroom.note": "version one" });
    expect(sent.instrumentVersion).toBe("role-instrument/1.0.0");
    expect(outbox.submissionHash({ answers: sent.answers, respondentRelationship: "teacher", instrumentVersion: "role-instrument/1.0.0", locale: null })).toBe(
      queued.payloadHash,
    );
    // The live row still holds the edit, unsubmitted.
    expect(((await assessmentRow(row.id)).responses as Record<string, unknown>)["classroom.note"]).toBe("UNSUBMITTED EDIT");
  });

  it("a delivery acknowledges only its own version", async () => {
    const a = actor("sv-teacher-2", "teacher");
    await store.saveSection(db, a, "sv-c", "classroom", { note: "v1" });
    const v1 = await submit(a, "sv-c");
    await store.saveSection(db, a, "sv-c", "classroom", { note: "v2" });
    const v2 = await submit(a, "sv-c");
    expect(v2.row.submissionVersion).toBe(v1.row.submissionVersion + 1);

    // Only v1 is delivered so far (v2 is held back).
    const { eq } = await import("drizzle-orm");
    await db.update(schema.assessmentSyncOutbox).set({ nextAttemptAt: new Date(Date.now() + 3_600_000) }).where(eq(schema.assessmentSyncOutbox.clientAssessmentId, v2.queued.clientAssessmentId));
    await outbox.processAssessmentOutbox(db, { limit: 20 });
    expect(delivered.map((d) => d.clientAssessmentId)).toContain(v1.queued.clientAssessmentId);
    let row = await assessmentRow(v1.row.id);
    expect(row.syncStatus).toBe("sync_pending"); // NOT synced: the current submission (v2) is still queued
    expect(row.syncedAt).toBeNull();

    await db.update(schema.assessmentSyncOutbox).set({ nextAttemptAt: new Date(0) }).where(eq(schema.assessmentSyncOutbox.clientAssessmentId, v2.queued.clientAssessmentId));
    await outbox.processAssessmentOutbox(db, { limit: 20 });
    row = await assessmentRow(v1.row.id);
    expect(row.syncStatus).toBe("synced");
    expect(delivered.find((d) => d.clientAssessmentId === v2.queued.clientAssessmentId)?.answers).toEqual({ "classroom.note": "v2" });
    expect((await outboxRows(v1.row.id)).map((r) => [r.submissionVersion, r.status])).toEqual([
      [v1.row.submissionVersion, "delivered"],
      [v2.row.submissionVersion, "delivered"],
    ]);
  });

  it("an older version's failure never overwrites the newer submission's status", async () => {
    const a = actor("sv-teacher-3", "teacher");
    await store.saveSection(db, a, "sv-d", "classroom", { note: "v1" });
    const v1 = await submit(a, "sv-d");
    await store.saveSection(db, a, "sv-d", "classroom", { note: "v2" });
    const v2 = await submit(a, "sv-d");
    failing.add(v1.queued.clientAssessmentId);

    await outbox.processAssessmentOutbox(db, { limit: 20 });
    const row = await assessmentRow(v1.row.id);
    expect(row.syncStatus).toBe("synced"); // v2 delivered; v1's failure is recorded on its own outbox row only
    expect(row.syncError).toBeNull();
    expect((await outboxRows(v1.row.id)).map((r) => [r.submissionVersion, r.status, r.lastError])).toEqual([
      [v1.row.submissionVersion, "failed", "refused_for_test"],
      [v2.row.submissionVersion, "delivered", null],
    ]);
  });

  it("a snapshot that no longer matches its hash is never delivered", async () => {
    const a = actor("sv-teacher-4", "teacher");
    await store.saveSection(db, a, "sv-e", "classroom", { note: "original" });
    const { queued } = await submit(a, "sv-e");
    const { eq } = await import("drizzle-orm");
    await db
      .update(schema.assessmentSyncOutbox)
      .set({ payload: { answers: { "classroom.note": "tampered" }, respondentRelationship: "teacher", instrumentVersion: "role-instrument/1.0.0", locale: null } })
      .where(eq(schema.assessmentSyncOutbox.clientAssessmentId, queued.clientAssessmentId));
    await outbox.processAssessmentOutbox(db, { limit: 20 });
    expect(delivered.find((d) => d.clientAssessmentId === queued.clientAssessmentId)).toBeUndefined();
    const [row] = (await db.select().from(schema.assessmentSyncOutbox).where(eq(schema.assessmentSyncOutbox.clientAssessmentId, queued.clientAssessmentId)));
    expect([row.status, row.lastError]).toEqual(["failed", "snapshot_integrity"]);
  });

  it("the same content hashes equally whatever the key order; different content does not", () => {
    const one = outbox.submissionHash({ a: 1, b: { y: [1, 2], x: null } });
    expect(outbox.submissionHash({ b: { x: null, y: [1, 2] }, a: 1 })).toBe(one);
    expect(outbox.submissionHash({ a: 1, b: { y: [2, 1], x: null } })).not.toBe(one);
    expect(one).toMatch(/^sha256:[0-9a-f]{64}$/);
  });
});

describe("migration 0074 and rows queued before it", () => {
  it("a pre-0074 outbox row (no snapshot) is delivered from the live row; a legacy row submitted under another role is flagged", async () => {
    const { sql, eq } = await import("drizzle-orm");
    // Pre-0074 shapes: an outbox row with ids only, and an assessment created
    // for one role but queued under another.
    await db.execute(sql`
      INSERT INTO learner_assessments (id, tenant_id, learner_id, respondent_id, respondent_role, responses, submitted, submission_version, sync_status)
      VALUES
        ('legacy-plain', ${T}, 'sv-a', 'sv-legacy-1', 'caregiver', '{"home.note":"live answer"}'::jsonb, true, 1, 'sync_pending'),
        ('legacy-mixed', ${T}, 'sv-a', 'sv-legacy-2', 'caregiver', '{"home.note":"mixed"}'::jsonb, true, 1, 'synced')`);
    await db.execute(sql`
      INSERT INTO assessment_sync_outbox (id, tenant_id, learner_id, assessment_id, respondent_id, respondent_role, client_assessment_id, status, next_attempt_at)
      VALUES
        ('ob-plain', ${T}, 'sv-a', 'legacy-plain', 'sv-legacy-1', 'caregiver', 'legacy-plain:1', 'pending', now()),
        ('ob-mixed', ${T}, 'sv-a', 'legacy-mixed', 'sv-legacy-2', 'teacher', 'legacy-mixed:1', 'delivered', now())`);

    // Re-run the migration's own statements against these rows (they are
    // idempotent: IF NOT EXISTS columns and indexes, guarded updates).
    const here = path.dirname(new URL(import.meta.url).pathname);
    const migration = readFileSync(path.join(here, "..", "db", "migrations", "0074_assessment_actor_scope_outbox_snapshot.sql"), "utf8");
    for (const statement of migration.split("--> statement-breakpoint")) {
      if (statement.trim()) await db.execute(sql.raw(statement));
    }

    const [plain] = await db.select().from(schema.assessmentSyncOutbox).where(eq(schema.assessmentSyncOutbox.id, "ob-plain"));
    expect(plain.submissionVersion).toBe(1); // backfilled from the idempotency key
    expect(plain.payload).toBeNull();
    expect((await assessmentRow("legacy-mixed")).legacyRoleAmbiguity).toBe("submitted_under_other_role");
    expect((await assessmentRow("legacy-plain")).legacyRoleAmbiguity).toBeNull();

    await outbox.processAssessmentOutbox(db, { limit: 20 });
    expect(delivered.find((d) => d.clientAssessmentId === "legacy-plain:1")?.answers).toEqual({ "home.note": "live answer" });
    expect((await assessmentRow("legacy-plain")).syncStatus).toBe("synced");

    // The flagged row stays the caregiver's; the same person as a teacher
    // gets a row of their own rather than those answers.
    const asTeacher = await store.getOrCreateAssessment(db, actor("sv-legacy-2", "teacher"), "sv-a");
    expect(asTeacher.id).not.toBe("legacy-mixed");
    expect(asTeacher.answers).toEqual({});
  });
});

describe("the submit route's receipt", () => {
  it("names the actor, role, tenant, version, instrument revision and the content hash that was queued", async () => {
    const { sealSession } = await import("../../lib/auth/cookie-crypto");
    currentCookie = await sealSession({ userId: "sv-parent", role: "parent", tenantId: T });
    const parent = actor("sv-parent", "parent");
    await store.saveSection(db, parent, "sv-a", "communicationMode", { mode: "verbal" });
    await store.saveSection(db, parent, "sv-a", "deviceInteraction", { mode: "independent" });
    await store.saveSection(db, parent, "sv-a", "responseMethod", { method: "touch_select" });

    const { POST } = await import("../../app/api/assessments/[learnerId]/submit/route");
    const res = await POST(
      new Request("http://localhost/api/assessments/sv-a/submit", { method: "POST", body: JSON.stringify({ relationship: "mother", locale: "en" }) }),
      { params: Promise.resolve({ learnerId: "sv-a" }) },
    );
    expect(res.status).toBe(200);
    const body = (await res.json()) as { data: { id: string; submissionVersion: number; receipt: Record<string, unknown> } };
    const { receipt } = body.data;
    expect(receipt).toMatchObject({
      assessmentId: body.data.id,
      learnerId: "sv-a",
      tenantId: T,
      respondentId: "sv-parent",
      respondentRole: "parent",
      respondentRelationship: "mother",
      submissionVersion: 1,
      instrumentVersion: "legacy-instrument/1",
      clientAssessmentId: `${body.data.id}:1`,
    });
    expect(receipt.payloadHash).toMatch(/^sha256:[0-9a-f]{64}$/);
    expect(typeof receipt.submittedAt).toBe("string");

    // The receipt's hash is the queued snapshot's, and that snapshot is what
    // was (or will be) delivered — the three submitted answers, nothing else.
    const [queuedRow] = await outboxRows(body.data.id);
    expect(queuedRow.payloadHash).toBe(receipt.payloadHash);
    expect((queuedRow.payload as { answers: unknown; locale: unknown }).answers).toEqual({
      "communicationMode.mode": "verbal",
      "deviceInteraction.mode": "independent",
      "responseMethod.method": "touch_select",
    });
    expect((queuedRow.payload as { locale: unknown }).locale).toBe("en");
  });
});
