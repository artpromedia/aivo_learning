/**
 * Account deletion REQUESTS (store compliance — Apple 5.1.1(v) + Play policy):
 * create is idempotent and audited, the pending request is readable and
 * self-cancellable (only while pending), learner sessions are denied, and no
 * data is deleted by any of it — the row only queues the admin workflow.
 */
import { describe, it, expect, beforeAll } from "vitest";
import { and, eq } from "drizzle-orm";
import { createTestDb, type Db } from "../db/client";
import { seed } from "../db/seed";
import * as s from "../db/schema";
import { DEFAULT_TENANT_ID as T, type Actor } from "../core/rbac";
import {
  createDeletionRequest,
  getDeletionRequest,
  cancelDeletionRequest,
} from "../services/compliance/accountDeletion";

const parent: Actor = { id: "ppl-sarah", role: "parent", tenantId: T };
const teacher: Actor = { id: "ppl-alvarez", role: "teacher", tenantId: T };
const learner: Actor = { id: "liam", role: "learner", tenantId: T };

let db: Db;
beforeAll(async () => { db = await createTestDb(); await seed(db); });

describe("account deletion requests — create / read / cancel", () => {
  it("a parent queues a request: row persisted, learners enumerated, audit appended — nothing deleted", async () => {
    const view = await createDeletionRequest(db, parent, { reason: "Moving away" });
    expect(view.status).toBe("pending");
    expect(view.scope).toBe("account");
    expect(view.alreadyRequested).toBe(false);
    expect(view.reason).toBe("Moving away");

    const rows = await db.select().from(s.accountDeletionRequests)
      .where(and(eq(s.accountDeletionRequests.tenantId, T), eq(s.accountDeletionRequests.userId, "ppl-sarah")));
    expect(rows.length).toBe(1);
    // Learner enumeration recorded for operators (the parent's learners at request time).
    const notes = JSON.parse(rows[0].notes ?? "{}") as { learners: Array<{ id: string; name: string }> };
    expect(notes.learners.map((l) => l.id)).toContain("liam");
    expect(notes.learners.length).toBeGreaterThanOrEqual(7);

    const audit = await db.select().from(s.auditEvents)
      .where(and(eq(s.auditEvents.tenantId, T), eq(s.auditEvents.action, "account_deletion_requested")));
    expect(audit.length).toBe(1);
    expect(audit[0].subjectId).toBe("ppl-sarah");

    // NO deletion happened: the learners are all still there.
    const learners = await db.select().from(s.learners).where(eq(s.learners.tenantId, T));
    expect(learners.length).toBeGreaterThanOrEqual(7);
  });

  it("create is idempotent: an existing open request is returned, not duplicated (and not re-audited)", async () => {
    const first = await getDeletionRequest(db, parent);
    const again = await createDeletionRequest(db, parent);
    expect(again.alreadyRequested).toBe(true);
    expect(again.id).toBe(first!.id);
    const rows = await db.select().from(s.accountDeletionRequests)
      .where(eq(s.accountDeletionRequests.userId, "ppl-sarah"));
    expect(rows.length).toBe(1);
    const audit = await db.select().from(s.auditEvents)
      .where(and(eq(s.auditEvents.tenantId, T), eq(s.auditEvents.action, "account_deletion_requested")));
    expect(audit.length).toBe(1);
  });

  it("the open request is scoped to its owner and tenant", async () => {
    // Another same-tenant user sees nothing.
    expect(await getDeletionRequest(db, teacher)).toBeNull();
    // The same user id in a DIFFERENT tenant sees nothing (no cross-tenant read).
    expect(await getDeletionRequest(db, { ...parent, tenantId: "tenant-other" })).toBeNull();
  });

  it("cancel: only the owner's own PENDING request; audited; a new request can then be queued", async () => {
    // Someone else has nothing to cancel.
    expect(await cancelDeletionRequest(db, teacher)).toBeNull();

    const cancelled = await cancelDeletionRequest(db, parent);
    expect(cancelled?.status).toBe("cancelled");
    expect(cancelled?.cancelledAt).toBeTruthy();
    expect(await getDeletionRequest(db, parent)).toBeNull();
    const audit = await db.select().from(s.auditEvents)
      .where(and(eq(s.auditEvents.tenantId, T), eq(s.auditEvents.action, "account_deletion_cancelled")));
    expect(audit.length).toBe(1);

    // Cancelling again is a no-op (nothing pending).
    expect(await cancelDeletionRequest(db, parent)).toBeNull();

    // The partial-unique open index only blocks OPEN duplicates — a fresh request queues fine.
    const second = await createDeletionRequest(db, parent);
    expect(second.alreadyRequested).toBe(false);
    expect(second.status).toBe("pending");
  });

  it("a processing request can no longer be self-cancelled", async () => {
    await db.update(s.accountDeletionRequests)
      .set({ status: "processing" })
      .where(and(eq(s.accountDeletionRequests.userId, "ppl-sarah"), eq(s.accountDeletionRequests.status, "pending")));
    expect(await cancelDeletionRequest(db, parent)).toBeNull();
    // Still visible as the open request (status processing).
    expect((await getDeletionRequest(db, parent))?.status).toBe("processing");
    // And create stays idempotent against the processing row.
    expect((await createDeletionRequest(db, parent)).alreadyRequested).toBe(true);
  });

  it("learner sessions are denied — learner profiles are deleted via the parent account", async () => {
    await expect(createDeletionRequest(db, learner)).rejects.toThrow(/learner_accounts_delete_via_parent/);
    await expect(getDeletionRequest(db, learner)).rejects.toThrow(/learner_accounts_delete_via_parent/);
    await expect(cancelDeletionRequest(db, learner)).rejects.toThrow(/learner_accounts_delete_via_parent/);
  });

  it("a professional (teacher) request records an empty learner enumeration with the scope note", async () => {
    const view = await createDeletionRequest(db, teacher);
    expect(view.status).toBe("pending");
    const [row] = await db.select().from(s.accountDeletionRequests)
      .where(eq(s.accountDeletionRequests.userId, "ppl-alvarez"));
    const notes = JSON.parse(row.notes ?? "{}") as { learners: unknown[]; learnerScopeNote: string };
    expect(notes.learners).toEqual([]);
    expect(notes.learnerScopeNote).toMatch(/professional account/);
  });
});
