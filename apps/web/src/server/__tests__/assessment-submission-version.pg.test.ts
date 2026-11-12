/**
 * Adult-instrument submission on a REAL PostgreSQL server (gated on
 * DATABASE_URL; skips on PGlite-only runs, FAILS without a database under
 * AIVO_REQUIRE_DB_CERTIFICATION=1).
 *
 * assessment-submission-version.test.ts pins the snapshot and version rules on
 * PGlite, where every statement runs on one connection. With independent
 * connections this proves the parts that only overlap can break:
 *
 *   - two submits of one draft at the same moment produce ONE version and ONE
 *     queued snapshot (the second sees the version it read is gone);
 *   - two workers draining at once hand a version to the canonical service
 *     exactly once;
 *   - an acknowledgement that arrives after the adult resubmitted clears only
 *     the version it delivered: the delivered payload is the snapshot taken at
 *     that submit, and the row is not "synced" while the newer version waits;
 *   - the first open of an instrument from two tabs creates one row, and one
 *     person holds one row per role.
 *
 *   DATABASE_URL=postgres://…/aivo_web_cert \
 *     pnpm exec vitest run src/server/__tests__/assessment-submission-version.pg.test.ts
 *
 * The database must be the web app's OWN (migrated here with the web journal).
 */
import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from "vitest";
import path from "node:path";
import { and, asc, eq, sql } from "drizzle-orm";
import * as schema from "../db/schema";
import { pgSuiteDatabaseUrl } from "@/test/pg-gate";
import type { Db } from "../db/client";

vi.mock("next/headers", () => ({
  cookies: async () => ({ get: () => undefined }),
  headers: async () => ({ get: () => null }),
}));

/** What the worker handed to canonical delivery, in call order. */
const delivered: Array<{ clientAssessmentId: string; answers: Record<string, unknown> }> = [];
/** When set, a delivery waits on it before answering (keeps a version in flight). */
let gate: Promise<void> | null = null;
/** Resolves when a delivery has started (the worker is inside the canonical call). */
let started: (() => void) | null = null;
vi.mock("../services/assessment/sync", async (importOriginal) => {
  const actual = await importOriginal<typeof import("../services/assessment/sync")>();
  return {
    ...actual,
    deliverAssessmentToCanonical: vi.fn(async (input: { clientAssessmentId: string; answers: Record<string, unknown> }) => {
      delivered.push({ clientAssessmentId: input.clientAssessmentId, answers: structuredClone(input.answers) });
      started?.();
      if (gate) await gate;
      else await new Promise((r) => setTimeout(r, 60)); // long enough for a second worker to reach its claim
      return { delivered: true };
    }),
  };
});

const URL_ = pgSuiteDatabaseUrl(); // skips without a DB; FAILS without one under AIVO_REQUIRE_DB_CERTIFICATION=1
const T = `tenant-instrument-pg-${Date.now()}`;

describe.skipIf(!URL_)("adult-instrument submission on real Postgres", () => {
  let connA: Db;
  let connB: Db;
  let store: typeof import("../services/assessment/store");
  let outbox: typeof import("../services/assessment/outbox");
  const closers: Array<() => Promise<void>> = [];
  let n = 0;

  type Role = "parent" | "caregiver" | "teacher" | "therapist";
  const actor = (id: string, role: Role) => ({ id, role, tenantId: T });
  const learner = async () => {
    const id = `kid-instrument-pg-${Date.now()}-${(n += 1)}`;
    await connA.insert(schema.learners).values({ id, tenantId: T, firstName: "Kid", lastName: id, grade: "Grade 3", guardianIds: ["adult-pg"] });
    return id;
  };

  /** Submit the actor's draft the way the route does: version check and snapshot in one transaction. */
  async function submit(conn: Db, a: ReturnType<typeof actor>, learnerId: string, expectedVersion: number) {
    return conn.transaction(async (tx) => {
      const row = await store.markSubmitted(tx as unknown as Db, {
        tenantId: a.tenantId,
        respondentRole: a.role,
        learnerId,
        respondentId: a.id,
        relationship: a.role,
        instrumentVersion: "role-instrument/1.0.0",
        expectedVersion,
      });
      if (!row) return null;
      const queued = await outbox.enqueueAssessmentSync(tx as unknown as Db, {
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
    });
  }
  const outboxRows = (assessmentId: string) =>
    connA
      .select()
      .from(schema.assessmentSyncOutbox)
      .where(eq(schema.assessmentSyncOutbox.assessmentId, assessmentId))
      .orderBy(asc(schema.assessmentSyncOutbox.submissionVersion));

  beforeAll(async () => {
    const postgres = (await import("postgres")).default;
    const { drizzle } = await import("drizzle-orm/postgres-js");
    const { migrate } = await import("drizzle-orm/postgres-js/migrator");
    const open = async (): Promise<Db> => {
      const client = postgres(URL_!, { max: 6, onnotice: () => undefined });
      closers.push(() => client.end({ timeout: 5 }));
      return drizzle(client, { schema }) as unknown as Db;
    };
    connA = await open();
    await migrate(connA as never, { migrationsFolder: path.join(process.cwd(), "src", "server", "db", "migrations") });
    connB = await open();
    // Open every pooled connection now, so overlapping calls really overlap.
    for (const conn of [connA, connB]) {
      await Promise.all(Array.from({ length: 6 }, () => conn.execute(sql`SELECT pg_sleep(0.05)`)));
    }
    store = await import("../services/assessment/store");
    outbox = await import("../services/assessment/outbox");
    vi.spyOn(console, "error").mockImplementation(() => undefined);
  }, 180_000);

  beforeEach(() => {
    delivered.length = 0;
    gate = null;
    started = null;
  });

  afterAll(async () => {
    if (connA) {
      await connA.delete(schema.assessmentSyncOutbox).where(eq(schema.assessmentSyncOutbox.tenantId, T));
      await connA.delete(schema.learnerAssessments).where(eq(schema.learnerAssessments.tenantId, T));
      await connA.delete(schema.learners).where(eq(schema.learners.tenantId, T));
    }
    for (const c of closers) await c();
    vi.restoreAllMocks();
  });

  it("the first open from two tabs creates one row; one person holds one row per role", async () => {
    const kid = await learner();
    const teacher = actor("adult-pg", "teacher");
    const opened = await Promise.all(
      Array.from({ length: 6 }, (_, i) => store.getOrCreateAssessment(i % 2 ? connA : connB, teacher, kid)),
    );
    expect(new Set(opened.map((d) => d.id)).size).toBe(1);
    const asParent = await store.getOrCreateAssessment(connB, actor("adult-pg", "parent"), kid);
    expect(asParent.id).not.toBe(opened[0].id);
    const rows = await connA
      .select()
      .from(schema.learnerAssessments)
      .where(and(eq(schema.learnerAssessments.tenantId, T), eq(schema.learnerAssessments.learnerId, kid)));
    expect(rows.map((r) => r.respondentRole).sort()).toEqual(["parent", "teacher"]);
    // The key is the database's: a second row for the same actor, role and tenant is refused.
    await expect(
      connA.insert(schema.learnerAssessments).values({ tenantId: T, learnerId: kid, respondentId: "adult-pg", respondentRole: "teacher" }),
    ).rejects.toThrow();
  });

  it("two submits of one draft at the same moment produce one version and one queued snapshot", async () => {
    for (let round = 0; round < 4; round += 1) {
      const kid = await learner();
      const teacher = actor("adult-pg", "teacher");
      await store.saveSection(connA, teacher, kid, "classroom", { note: `round ${round}` });
      const before = await store.getOrCreateAssessment(connA, teacher, kid);

      const [a, b] = await Promise.all([
        submit(connA, teacher, kid, before.submissionVersion),
        submit(connB, teacher, kid, before.submissionVersion),
      ]);
      const winners = [a, b].filter((r) => r !== null);
      expect(winners).toHaveLength(1);
      expect(winners[0]!.row.submissionVersion).toBe(before.submissionVersion + 1);

      const queued = await outboxRows(before.id);
      expect(queued).toHaveLength(1);
      expect(queued[0].submissionVersion).toBe(before.submissionVersion + 1);
      expect((queued[0].payload as { answers: unknown }).answers).toEqual({ "classroom.note": `round ${round}` });
      expect(queued[0].payloadHash).toBe(winners[0]!.queued!.payloadHash);
    }
  });

  it("two workers draining at once hand a version to the canonical service exactly once", async () => {
    const kid = await learner();
    const teacher = actor("adult-pg", "teacher");
    await store.saveSection(connA, teacher, kid, "classroom", { note: "once" });
    const before = await store.getOrCreateAssessment(connA, teacher, kid);
    const submitted = (await submit(connA, teacher, kid, before.submissionVersion))!;

    await Promise.all([
      outbox.processAssessmentOutbox(connA, { limit: 10 }),
      outbox.processAssessmentOutbox(connB, { limit: 10 }),
    ]);
    expect(delivered.filter((d) => d.clientAssessmentId === submitted.queued!.clientAssessmentId)).toHaveLength(1);
    const dto = await store.getOrCreateAssessment(connB, teacher, kid);
    expect(dto).toMatchObject({ taskState: "submitted", syncState: "canonically_accepted", respondentId: "adult-pg" });
    expect((await outboxRows(before.id)).map((r) => r.status)).toEqual(["delivered"]);
  });

  it("an acknowledgement that arrives after a resubmission clears only the version it delivered", async () => {
    const kid = await learner();
    const teacher = actor("adult-pg", "teacher");
    await store.saveSection(connA, teacher, kid, "classroom", { note: "v1" });
    const before = await store.getOrCreateAssessment(connA, teacher, kid);
    const v1 = (await submit(connA, teacher, kid, before.submissionVersion))!;

    // Worker A takes v1 and waits inside the canonical call.
    let release!: () => void;
    gate = new Promise<void>((r) => (release = r));
    const inFlight = new Promise<void>((r) => (started = r));
    const workerA = outbox.processAssessmentOutbox(connA, { limit: 10 });
    await inFlight;

    // Meanwhile the adult edits and resubmits on another connection.
    await store.saveSection(connB, teacher, kid, "classroom", { note: "v2" });
    const v2 = (await submit(connB, teacher, kid, v1.row.submissionVersion))!;
    expect(v2.row.submissionVersion).toBe(v1.row.submissionVersion + 1);

    // v1's acknowledgement lands now.
    gate = null;
    started = null;
    release();
    await workerA;

    // What was delivered for v1 is what was submitted as v1, not the live answers.
    expect(delivered[0]).toEqual({ clientAssessmentId: v1.queued!.clientAssessmentId, answers: { "classroom.note": "v1" } });
    // v1 is acknowledged; the row is NOT synced, because v2 is still queued.
    let dto = await store.getOrCreateAssessment(connB, teacher, kid);
    expect(dto.submissionVersion).toBe(v2.row.submissionVersion);
    expect(dto.syncState).toBe("sync_pending");

    // v2 is delivered with its own snapshot, and only then is the row synced.
    await outbox.processAssessmentOutbox(connB, { limit: 10 });
    expect(delivered.find((d) => d.clientAssessmentId === v2.queued!.clientAssessmentId)?.answers).toEqual({ "classroom.note": "v2" });
    dto = await store.getOrCreateAssessment(connA, teacher, kid);
    expect(dto.syncState).toBe("canonically_accepted");
    expect((await outboxRows(before.id)).map((r) => [r.submissionVersion, r.status])).toEqual([
      [v1.row.submissionVersion, "delivered"],
      [v2.row.submissionVersion, "delivered"],
    ]);
  });
});
