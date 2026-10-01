/**
 * Teacher roster mirror (microservices topology → web-local scoping tables).
 *
 * The IEP module's guards read web-local `learner_teachers`, but in the
 * microservices topology those links are created in family-svc. The sync
 * seam mirrors the canonical GET /api/teacher/roster on a scope-guard miss:
 * topology-aware (no-op when FAMILY_SVC_URL is unset), TTL rate-limited,
 * fail-closed, and it propagates revocations.
 */
import { afterEach, beforeAll, describe, expect, it, vi } from "vitest";
import { and, eq } from "drizzle-orm";

vi.mock("@/lib/auth/session", () => ({
  getSession: vi.fn(async () => ({
    userId: "tch-new",
    role: "teacher",
    tenantId: "tenant-default",
    accessToken: "session-token",
  })),
}));
vi.mock("@/lib/services/auth", () => ({
  mintServiceToken: vi.fn(async () => "minted-token"),
}));

import { createTestDb, type Db } from "../db/client";
import { seed } from "../db/seed";
import { DEFAULT_TENANT_ID as T, type Actor } from "../core/rbac";
import { teacherCanAccessLearner, assertCanReadLearner } from "../core/scope";
import {
  applyTeacherRoster,
  syncTeacherLinksFromFamilySvc,
  resetTeacherScopeSyncTtl,
} from "../services/family/teacher-scope-sync";
import { learners, learnerTeachers } from "../db/schema";

const ENV_KEY = "FAMILY_SVC_URL";
const originalEnv = process.env[ENV_KEY];

let db: Db;
beforeAll(async () => {
  db = await createTestDb();
  await seed(db);
});

afterEach(() => {
  if (originalEnv === undefined) delete process.env[ENV_KEY];
  else process.env[ENV_KEY] = originalEnv;
  vi.unstubAllGlobals();
  resetTeacherScopeSyncTtl();
});

const rosterItem = (learnerId: string, over: Record<string, unknown> = {}) => ({
  learnerId,
  learnerName: "Remote Learner",
  gradeLevel: "5",
  source: "parent_invite" as const,
  classroomId: null,
  ...over,
});

describe("syncTeacherLinksFromFamilySvc", () => {
  it("is a no-op in the self-contained topology (FAMILY_SVC_URL unset)", async () => {
    delete process.env[ENV_KEY];
    const fetchSpy = vi.fn();
    vi.stubGlobal("fetch", fetchSpy);
    const actor = { id: "tch-new", tenantId: T };
    expect(await syncTeacherLinksFromFamilySvc(db, actor)).toBe(false);
    expect(fetchSpy).not.toHaveBeenCalled();
  });

  it("mirrors the canonical roster so an unlinked teacher's guard flips to allowed", async () => {
    process.env[ENV_KEY] = "http://family.internal:3010";
    const fetchSpy = vi.fn(
      async () => new Response(JSON.stringify([rosterItem("remote-l1")]), { status: 200 }),
    );
    vi.stubGlobal("fetch", fetchSpy);

    const actor: Actor = { id: "tch-new", role: "teacher", tenantId: T };
    // Neither the learner nor the link exists locally — the guard must
    // consult family-svc, mirror both, and allow.
    expect(await teacherCanAccessLearner(db, actor, "remote-l1")).toBe(true);
    const [rosterUrl] = fetchSpy.mock.calls[0] as unknown as [URL | string];
    expect(String(rosterUrl)).toBe("http://family.internal:3010/api/teacher/roster");

    const [mirrored] = await db.select().from(learners).where(eq(learners.id, "remote-l1"));
    expect(mirrored?.firstName).toBe("Remote");
    expect(mirrored?.guardianIds ?? []).toEqual([]); // no fabricated guardians
    const [link] = await db
      .select()
      .from(learnerTeachers)
      .where(and(eq(learnerTeachers.learnerId, "remote-l1"), eq(learnerTeachers.teacherId, "tch-new")));
    expect(link?.status).toBe("ACCEPTED");
    expect(link?.source).toBe("parent_invite");

    // assertCanReadLearner (IEP-surface guard) agrees.
    expect(await assertCanReadLearner(db, actor, "remote-l1")).toBe(true);
  });

  it("rate-limits: a second sync within the TTL does not refetch", async () => {
    process.env[ENV_KEY] = "http://family.internal:3010";
    const fetchSpy = vi.fn(async () => new Response("[]", { status: 200 }));
    vi.stubGlobal("fetch", fetchSpy);
    const actor = { id: "tch-ttl", tenantId: T };
    expect(await syncTeacherLinksFromFamilySvc(db, actor)).toBe(true);
    expect(await syncTeacherLinksFromFamilySvc(db, actor)).toBe(false);
    expect(fetchSpy).toHaveBeenCalledTimes(1);
  });

  it("fails closed on upstream errors (local answer stands, nothing written)", async () => {
    process.env[ENV_KEY] = "http://family.internal:3010";
    vi.stubGlobal("fetch", vi.fn(async () => new Response("{}", { status: 500 })));
    expect(await syncTeacherLinksFromFamilySvc(db, { id: "tch-err", tenantId: T })).toBe(false);

    resetTeacherScopeSyncTtl();
    vi.stubGlobal("fetch", vi.fn(async () => { throw new Error("ECONNREFUSED"); }));
    expect(await syncTeacherLinksFromFamilySvc(db, { id: "tch-err", tenantId: T })).toBe(false);
  });
});

describe("applyTeacherRoster (reconciliation)", () => {
  it("upgrades a PENDING link and revokes local links the roster no longer contains", async () => {
    const actor = { id: "tch-recon", tenantId: T };
    await db.insert(learners).values([
      { id: "recon-a", tenantId: T, firstName: "A", lastName: "One" },
      { id: "recon-b", tenantId: T, firstName: "B", lastName: "Two" },
    ]);
    await db.insert(learnerTeachers).values([
      { tenantId: T, learnerId: "recon-a", teacherId: actor.id, status: "PENDING", source: "parent_invite" },
      { tenantId: T, learnerId: "recon-b", teacherId: actor.id, status: "ACCEPTED", source: "district" },
    ]);

    // Canonical truth: only recon-a remains, now via both tracks.
    await applyTeacherRoster(db, actor, [
      rosterItem("recon-a", { source: "both", learnerName: "A One" }),
    ]);

    const rows = await db
      .select()
      .from(learnerTeachers)
      .where(and(eq(learnerTeachers.teacherId, actor.id), eq(learnerTeachers.tenantId, T)));
    const byLearner = new Map(rows.map((r) => [r.learnerId, r]));
    expect(byLearner.get("recon-a")?.status).toBe("ACCEPTED");
    expect(byLearner.get("recon-a")?.source).toBe("both");
    expect(byLearner.get("recon-b")?.status).toBe("REVOKED");
  });

  it("is idempotent for an already-ACCEPTED matching link", async () => {
    const actor = { id: "tch-idem", tenantId: T };
    await applyTeacherRoster(db, actor, [rosterItem("idem-l1")]);
    await applyTeacherRoster(db, actor, [rosterItem("idem-l1")]);
    const rows = await db
      .select()
      .from(learnerTeachers)
      .where(and(eq(learnerTeachers.teacherId, actor.id), eq(learnerTeachers.learnerId, "idem-l1")));
    expect(rows).toHaveLength(1);
    expect(rows[0].status).toBe("ACCEPTED");
  });

  it("stores cross-tenant roster learners and links under the learner tenant", async () => {
    const actor = { id: "tch-cross-tenant-mirror", tenantId: "tenant-cross-school" };
    await applyTeacherRoster(db, actor, [
      rosterItem("cross-tenant-mirror-learner", { learnerTenantId: "tenant-cross-family" }),
    ]);

    const [learner] = await db
      .select()
      .from(learners)
      .where(eq(learners.id, "cross-tenant-mirror-learner"));
    const [link] = await db
      .select()
      .from(learnerTeachers)
      .where(
        and(
          eq(learnerTeachers.teacherId, actor.id),
          eq(learnerTeachers.learnerId, "cross-tenant-mirror-learner"),
        ),
      );
    expect(learner?.tenantId).toBe("tenant-cross-family");
    expect(link?.tenantId).toBe("tenant-cross-family");
  });

  it("revokes accepted links across tenants when the canonical roster omits them", async () => {
    const actor = { id: "tch-cross-tenant-revoke", tenantId: "tenant-cross-school" };
    await db.insert(learners).values({
      id: "cross-tenant-revoke-learner",
      tenantId: "tenant-cross-family",
      firstName: "Remote",
      lastName: "Learner",
    });
    await db.insert(learnerTeachers).values({
      tenantId: "tenant-cross-family",
      learnerId: "cross-tenant-revoke-learner",
      teacherId: actor.id,
      status: "ACCEPTED",
      source: "parent_invite",
    });

    await applyTeacherRoster(db, actor, []);

    const [link] = await db
      .select()
      .from(learnerTeachers)
      .where(
        and(
          eq(learnerTeachers.teacherId, actor.id),
          eq(learnerTeachers.learnerId, "cross-tenant-revoke-learner"),
        ),
      );
    expect(link?.status).toBe("REVOKED");
  });
});
