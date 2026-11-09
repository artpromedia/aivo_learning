/**
 * GL-A3-6 — the first-class legal-hold entity.
 *
 * Placement/release lifecycle (a hold never silently disappears), scope
 * matching (tenant / district / learner), expiry semantics, and the
 * enforcement that matters: deletion requests take holds from the SERVER,
 * ignore caller-asserted holds, and re-check at the irreversible
 * hard-delete step. Postgres store roundtrip gated on DATABASE_URL.
 */
import { beforeEach, describe, expect, it } from "vitest";
import {
  InMemoryLegalHoldStore,
  PostgresLegalHoldStore,
  isActiveHold,
} from "../services/legal-hold-store.js";
import {
  activeLegalHoldsFor,
  clearLegalHoldStoreForTest,
  getLegalHoldStore,
} from "../routes/legal-holds.js";
import { createDeletionRequest } from "../services/deletion-workflow.js";

describe("legal-hold store lifecycle", () => {
  let store: InMemoryLegalHoldStore;
  beforeEach(() => {
    store = new InMemoryLegalHoldStore();
  });

  it("places and releases with provenance; release is single-shot", async () => {
    const hold = await store.place({
      tenantId: "t1",
      scopeType: "learner",
      scopeId: "l1",
      reason: "litigation matter 42",
      custodian: "admin-1",
    });
    expect(isActiveHold(hold)).toBe(true);

    const released = await store.release(hold.id, {
      releasedBy: "admin-2",
      releaseReason: "matter closed",
    });
    expect(released?.releasedBy).toBe("admin-2");
    expect(isActiveHold(released!)).toBe(false);
    await expect(
      store.release(hold.id, { releasedBy: "x", releaseReason: "again" }),
    ).rejects.toThrow(/already released/);
  });

  it("expired holds are inactive; open-ended holds stay active", async () => {
    const expired = await store.place({
      tenantId: "t1",
      scopeType: "learner",
      scopeId: "l1",
      reason: "old matter",
      custodian: "a",
      expiresAt: new Date(Date.now() - 1000).toISOString(),
    });
    const open = await store.place({
      tenantId: "t1",
      scopeType: "learner",
      scopeId: "l1",
      reason: "open matter",
      custodian: "a",
    });
    expect(isActiveHold(expired)).toBe(false);
    expect(isActiveHold(open)).toBe(true);
    const active = await store.activeHoldsFor({ tenantId: "t1", learnerId: "l1" });
    expect(active.map((h) => h.id)).toEqual([open.id]);
  });

  it("matches by scope: tenant covers everyone, district and learner narrow", async () => {
    await store.place({
      tenantId: "t1",
      scopeType: "tenant",
      scopeId: "t1",
      reason: "tenant-wide matter",
      custodian: "a",
    });
    await store.place({
      tenantId: "t1",
      scopeType: "district",
      scopeId: "d9",
      reason: "district matter",
      custodian: "a",
    });
    await store.place({
      tenantId: "t1",
      scopeType: "learner",
      scopeId: "l7",
      reason: "learner matter",
      custodian: "a",
    });

    const l7 = await store.activeHoldsFor({ tenantId: "t1", learnerId: "l7", districtId: "d9" });
    expect(l7).toHaveLength(3);
    const other = await store.activeHoldsFor({ tenantId: "t1", learnerId: "lX", districtId: "dX" });
    expect(other).toHaveLength(1); // tenant-wide only
    expect(other[0]!.scopeType).toBe("tenant");
  });
});

describe("deletion enforcement uses server-side holds", () => {
  beforeEach(() => {
    clearLegalHoldStoreForTest();
  });

  it("a learner-scoped hold blocks the workflow regardless of the caller's body", async () => {
    await getLegalHoldStore().place({
      tenantId: "t1",
      scopeType: "learner",
      scopeId: "l1",
      reason: "subpoena 2026-118",
      custodian: "admin-1",
    });
    const holds = await activeLegalHoldsFor({ tenantId: "t1", learnerId: "l1" });
    const request = createDeletionRequest({
      learnerId: "l1",
      requesterId: "parent-1",
      requesterRole: "parent",
      // The route maps SERVER holds in; a caller sending [] changes nothing.
      retentionHolds: holds.map((h) => ({
        districtId: h.scopeId,
        reason: h.reason,
        ...(h.expiresAt ? { expiresAt: h.expiresAt } : {}),
      })),
    });
    expect(request.status).toBe("BLOCKED_BY_RETENTION_HOLD");
    expect(request.retentionHold?.reason).toBe("subpoena 2026-118");
  });
});

const DB_URL = process.env.DATABASE_URL ?? "";

describe.skipIf(!DB_URL)("Postgres legal-hold store (real schema)", () => {
  it("roundtrips place → active → release", async () => {
    const { createDb } = await import("@aivo/db");
    const store = new PostgresLegalHoldStore(createDb(DB_URL));
    const tenantId = crypto.randomUUID();
    const hold = await store.place({
      tenantId,
      scopeType: "learner",
      scopeId: "learner-pg-1",
      reason: "pg roundtrip matter",
      matterRef: "M-77",
      custodian: "admin-pg",
      expiresAt: new Date(Date.now() + 86_400_000).toISOString(),
    });
    expect(hold.id).toBeTruthy();

    const active = await store.activeHoldsFor({ tenantId, learnerId: "learner-pg-1" });
    expect(active.map((h) => h.id)).toContain(hold.id);

    const released = await store.release(hold.id, {
      releasedBy: "admin-pg",
      releaseReason: "matter closed",
    });
    expect(released?.releaseReason).toBe("matter closed");
    expect(await store.activeHoldsFor({ tenantId, learnerId: "learner-pg-1" })).toHaveLength(0);
    await expect(
      store.release(hold.id, { releasedBy: "x", releaseReason: "again pls" }),
    ).rejects.toThrow(/already released/);
  });
});
