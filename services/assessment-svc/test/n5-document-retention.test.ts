import { after, test } from "node:test";
import assert from "node:assert/strict";
import {
  createDb,
  tenants,
  users,
  learners,
  iepSourceDocuments,
} from "@aivo/db";
import { eq, inArray } from "drizzle-orm";
import { deleteIepDocumentDurably, runIepDocumentRetentionOnce } from "../src/jobs/iep-document-retention.js";
import { dbSuiteSkip } from "./helpers/db-gate.js";
const skip = dbSuiteSkip();
if (skip && process.env.AIVO_REQUIRE_DB_CERTIFICATION === "1")
  throw new Error("N5 requires DATABASE_URL");

// T3: every run owns its rows. storage_key is globally unique
// (iep_source_documents_storage_key_uidx), so a fixed key collides on a
// database an earlier run already used; each run suffixes its keys and
// deletes what it wrote in `after`.
const RUN = crypto.randomUUID();
const key = (name: string) => `${name}-${RUN}`;
const created = { tenants: [] as string[], subjects: [] as string[] };
function track(tenantId: string, ...subjects: string[]) {
  created.tenants.push(tenantId);
  created.subjects.push(...subjects);
}
after(async () => {
  if (skip || created.tenants.length === 0) return;
  const { dsarErasureFences } = await import("@aivo/db");
  const db = createDb(process.env.DATABASE_URL!);
  try {
    await db.delete(dsarErasureFences).where(inArray(dsarErasureFences.subjectId, created.subjects));
    await db.delete(iepSourceDocuments).where(inArray(iepSourceDocuments.tenantId, created.tenants));
    await db.delete(learners).where(inArray(learners.tenantId, created.tenants));
    await db.delete(users).where(inArray(users.tenantId, created.tenants));
    await db.delete(tenants).where(inArray(tenants.id, created.tenants));
  } finally {
    await (db as any).$client?.end?.();
  }
});

test(
  "N5 a historical review tombstone completes only after an idempotent storage delete; holds still win",
  { skip },
  async () => {
    const db = createDb(process.env.DATABASE_URL!);
    try {
      const [tenant] = await db
        .insert(tenants)
        .values({ name: "Synthetic historical deletion" })
        .returning();
      const [user] = await db
        .insert(users)
        .values({
          tenantId: tenant.id,
          role: "LEARNER",
          name: "Synthetic",
          email: `${crypto.randomUUID()}@test.local`,
        })
        .returning();
      const [learner] = await db
        .insert(learners)
        .values({
          tenantId: tenant.id,
          userId: user.id,
          parentId: user.id,
          name: "Synthetic",
        } as any)
        .returning();
      track(tenant.id, learner.id, user.id);
      const deletedAt = new Date("2026-10-01T12:00Z");
      const [doc] = await db
        .insert(iepSourceDocuments)
        .values({
          tenantId: tenant.id,
          learnerId: learner.id,
          fileName: "synthetic.pdf",
          mimeType: "application/pdf",
          sizeBytes: 1,
          sha256: "a".repeat(64),
          storageKey: key("historical-synthetic"),
          deletedAt,
          deletionStatus: "review",
          legalHold: true,
        })
        .returning();
      let calls = 0;
      const remove = async (key: string) => {
        assert.equal(key, doc.storageKey);
        calls++;
      };
      assert.equal(
        await deleteIepDocumentDurably(db, doc.id, new Date(), remove),
        "held",
      );
      assert.equal(calls, 0);
    await db.insert(iepSourceDocuments).values({ tenantId: tenant.id, learnerId: learner.id, fileName: "held.pdf", mimeType: "application/pdf", sizeBytes: 1, sha256: "b".repeat(64), storageKey: key("held-synthetic"), legalHold: true, retentionMode: "retain_30d", retainUntil: deletedAt });
    assert.ok((await runIepDocumentRetentionOnce(db)).skippedLegalHold >= 1);
      await db
        .update(iepSourceDocuments)
        .set({ legalHold: false })
        .where(eq(iepSourceDocuments.id, doc.id));
      const now = new Date();
      assert.equal(
        await deleteIepDocumentDurably(db, doc.id, now, async () => {
          calls++;
          throw new Error("controlled");
        }),
        "retrying",
      );
      assert.equal(
        await deleteIepDocumentDurably(
          db,
          doc.id,
          new Date(now.getTime() + 31_000),
          remove,
        ),
        "completed",
      );
      const [completed] = await db
        .select()
        .from(iepSourceDocuments)
        .where(eq(iepSourceDocuments.id, doc.id));
      assert.equal(completed.deletionStatus, "completed");
      assert.equal(completed.deletedAt?.getTime(), deletedAt.getTime());
      assert.equal(calls, 2);
    } finally {
      await (db as any).$client?.end?.();
    }
  },
);
test(
  "T13 storage errors retain a durable locator and retry state; a later confirmed delete completes",
  { skip },
  async () => {
    const db = createDb(process.env.DATABASE_URL!);
    const [tenant] = await db
      .insert(tenants)
      .values({ name: "N5 synthetic", type: "B2C_FAMILY" } as any)
      .returning();
    const [user] = await db
      .insert(users)
      .values({
        tenantId: tenant.id,
        name: "N5 synthetic",
        role: "LEARNER",
        email: `n5-${crypto.randomUUID()}@test.local`,
      } as any)
      .returning();
    const [learner] = await db
      .insert(learners)
      .values({
        tenantId: tenant.id,
        userId: user.id,
        parentId: user.id,
        name: "N5 synthetic",
      } as any)
      .returning();
    track(tenant.id, learner.id, user.id);
    const [doc] = await db
      .insert(iepSourceDocuments)
      .values({
        tenantId: tenant.id,
        learnerId: learner.id,
        fileName: "synthetic.pdf",
        mimeType: "application/pdf",
        sizeBytes: 1,
        sha256: "a".repeat(64),
        storageKey: key("synthetic-locator"),
      })
      .returning();
    const now = new Date();
    let calls = 0;
    assert.equal(
      await deleteIepDocumentDurably(db, doc.id, now, async () => {
        calls++;
        throw new Error("controlled outage");
      }),
      "retrying",
    );
    const [pending] = await db
      .select()
      .from(iepSourceDocuments)
      .where(eq(iepSourceDocuments.id, doc.id));
    assert.equal(pending.deletedAt, null);
    assert.equal(pending.storageKey, doc.storageKey);
    assert.equal(pending.deletionAttempts, 1);
    assert.equal(
      await deleteIepDocumentDurably(db, doc.id, now, async () => {
        calls++;
      }),
      "retrying",
    );
    assert.equal(calls, 1);
    const retryAt = new Date(now.getTime() + 31_000);
    assert.equal(
      await deleteIepDocumentDurably(db, doc.id, retryAt, async () => {
        calls++;
      }),
      "completed",
    );
    const [finished] = await db
      .select()
      .from(iepSourceDocuments)
      .where(eq(iepSourceDocuments.id, doc.id));
    assert.ok(finished.deletedAt);
    assert.equal(finished.deletionStatus, "completed");
    await (db as any).$client?.end?.();
  },
);

test(
  "N5 canonical subject fence prevents a later physical write at the actual storage boundary",
  { skip },
  async () => {
    const { withDocumentWrite, fenceDocumentWrites, DocumentWriteFenced } =
      await import("../src/lib/document-write-fence.js");
    const db = createDb(process.env.DATABASE_URL!);
    const [tenant] = await db
      .insert(tenants)
      .values({ name: "N5 fenced synthetic", type: "B2C_FAMILY" } as any)
      .returning();
    const [user] = await db
      .insert(users)
      .values({
        tenantId: tenant.id,
        name: "Synthetic",
        role: "LEARNER",
        email: `n5-${crypto.randomUUID()}@test.local`,
      } as any)
      .returning();
    const [learner] = await db
      .insert(learners)
      .values({
        tenantId: tenant.id,
        userId: user.id,
        parentId: user.id,
        name: "Synthetic",
      } as any)
      .returning();
    track(tenant.id, learner.id, user.id);
    let writes = 0;
    await withDocumentWrite(db, learner, async () => {
      writes++;
    });
    await fenceDocumentWrites(db, [learner.id], [learner.id, user.id]);
    await assert.rejects(
      withDocumentWrite(db, learner, async () => {
        writes++;
      }),
      DocumentWriteFenced,
    );
    assert.equal(writes, 1);
    await (db as any).$client?.end?.();
  },
);

test(
  "N5 actual subscriber exports live held document metadata and refuses an unconfirmed erasure receipt",
  { skip },
  async () => {
    const Fastify = (await import("fastify")).default;
    const { registerAssessmentGovernanceRoutes } =
      await import("../src/routes/governance.js");
    const db = createDb(process.env.DATABASE_URL!);
    const [tenant] = await db
      .insert(tenants)
      .values({ name: "N5 held synthetic", type: "B2C_FAMILY" } as any)
      .returning();
    const [user] = await db
      .insert(users)
      .values({
        tenantId: tenant.id,
        name: "Synthetic",
        role: "LEARNER",
        email: `n5-${crypto.randomUUID()}@test.local`,
      } as any)
      .returning();
    const [learner] = await db
      .insert(learners)
      .values({
        tenantId: tenant.id,
        userId: user.id,
        parentId: user.id,
        name: "Synthetic",
      } as any)
      .returning();
    track(tenant.id, learner.id, user.id);
    const [doc] = await db
      .insert(iepSourceDocuments)
      .values({
        tenantId: tenant.id,
        learnerId: learner.id,
        fileName: "synthetic.pdf",
        mimeType: "application/pdf",
        sizeBytes: 1,
        sha256: "a".repeat(64),
        storageKey: key("synthetic-held-locator"),
        legalHold: true,
      })
      .returning();
    const app = Fastify({ logger: false });
    app.decorate("db", db);
    registerAssessmentGovernanceRoutes(app);
    const request = {
      method: "POST" as const,
      headers: {
        "x-internal-key":
          process.env.INTERNAL_SERVICE_KEY ?? "aivo-internal-dev-key",
      },
      payload: { subjectId: user.id, tenantId: tenant.id },
    };
    try {
      const exported = await app.inject({
        ...request,
        url: "/__governance/export",
      });
      assert.equal(exported.statusCode, 200, exported.body);
      assert.equal(exported.json().counts.iep_source_documents, 1);
      assert.equal(exported.json().ok, true);
      const erased = await app.inject({
        ...request,
        url: "/__governance/erase",
      });
      assert.equal(erased.statusCode, 500, erased.body);
      assert.equal(erased.json().ok, false);
      const [preserved] = await db
        .select()
        .from(iepSourceDocuments)
        .where(eq(iepSourceDocuments.id, doc.id));
      assert.equal(preserved.storageKey, doc.storageKey);
      assert.equal(preserved.deletedAt, null);
    } finally {
      await app.close();
      await (db as any).$client?.end?.();
    }
  },
);
