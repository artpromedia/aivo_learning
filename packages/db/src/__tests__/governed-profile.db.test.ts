/**
 * Governing-revision selector (governed-profile.ts) against REAL Postgres.
 *
 * Pinned guarantees:
 *   - the governing revision is the newest APPROVED one by profile_version,
 *     however many newer pending/superseded revisions exist — the historic
 *     "10 newest of any status, then find approved" window lost it at 10;
 *   - a newer pending revision never displaces it and is reported by
 *     selectNewerRevisionContext (its own query) with the non-governing count;
 *   - tenant scoping: a row with the same learner_id under another tenant
 *     is invisible, even when it is approved and newer;
 *   - a learner with no approved revision has no governing revision (null),
 *     and its pending revisions are still reported;
 *   - selectNewerRevisionContext reads the newest pending revision and the
 *     count from ONE snapshot: a pending revision approved between two
 *     reads can never be reported while counted as none;
 *   - selectNewestPendingRevision answers exactly what
 *     selectNewerRevisionContext(...).newestPending answers, in ONE query
 *     and without the COUNT (the 1.0 family view reads only that).
 *
 * Needs a MIGRATED database, resolved like the package's other real-Postgres
 * suites: AIVO_TEST_DATABASE_URL first (what both CI legs that run
 * `pnpm --filter @aivo/db test` provide — ci.yml infra-integration and the
 * migrations.yml post-cycle step, each on a database already migrated to
 * HEAD), then DATABASE_URL for local runs
 * (`DATABASE_URL=… npx vitest run src/__tests__/governed-profile.db.test.ts`).
 * Skips with neither on ordinary runs; under AIVO_REQUIRE_DB_CERTIFICATION=1
 * a missing database FAILS instead of skipping.
 */
import { randomUUID } from "node:crypto";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { desc, eq, inArray, sql } from "drizzle-orm";
import { drizzle } from "drizzle-orm/postgres-js";
import postgres from "postgres";
import { createDb } from "../index.js";
import { learnerAdaptiveProfiles } from "../schema/adaptive.js";
import { learners } from "../schema/learners.js";
import { tenants } from "../schema/tenants.js";
import { users } from "../schema/users.js";
import {
  selectGoverningRevision,
  selectNewerRevisionContext,
  selectNewestPendingRevision,
  selectRevisionForBaselineSession,
} from "../governed-profile.js";

const url = process.env.AIVO_TEST_DATABASE_URL || process.env.DATABASE_URL;
if (!url && process.env.AIVO_REQUIRE_DB_CERTIFICATION === "1") {
  throw new Error(
    "AIVO_REQUIRE_DB_CERTIFICATION=1 but neither AIVO_TEST_DATABASE_URL nor DATABASE_URL is set — the governed-profile selector suite must execute, not skip",
  );
}

describe.runIf(!!url)("governing-revision selector (live Postgres)", () => {
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  let db: any;
  const learnerIds: string[] = [];
  const tenantIds: string[] = [];

  function revision(
    tenantId: string,
    learnerId: string,
    profileVersion: number,
    reviewStatus: "approved" | "pending_review" | "superseded",
    revisionReason = "evidence_synthesis",
  ) {
    return {
      tenantId,
      learnerId,
      profileVersion,
      enrolledGrade: "6",
      targetCurriculumGrade: "6",
      academicPlacements: {},
      revisionReason,
      reviewStatus,
    };
  }

  // The selector's discovery gate (0433) fails closed for a learner id with
  // no learners row under the tenant, so every fixture learner is a real one.
  async function newLearner() {
    const learnerId = randomUUID();
    const tenantId = randomUUID();
    learnerIds.push(learnerId);
    tenantIds.push(tenantId);
    const parentId = randomUUID();
    const userId = randomUUID();
    await db.execute(
      sql`INSERT INTO tenants (id, name) VALUES (${tenantId}::uuid, ${"governed-profile fixture"})`,
    );
    await db.execute(
      sql`INSERT INTO users (id, tenant_id, name, role)
          VALUES (${parentId}::uuid, ${tenantId}::uuid, ${"Fixture Parent"}, 'PARENT'),
                 (${userId}::uuid, ${tenantId}::uuid, ${"Fixture Learner"}, 'LEARNER')`,
    );
    await db.execute(
      sql`INSERT INTO learners (id, tenant_id, user_id, parent_id, name)
          VALUES (${learnerId}::uuid, ${tenantId}::uuid, ${userId}::uuid, ${parentId}::uuid, ${"Fixture Learner"})`,
    );
    return { tenantId, learnerId };
  }

  beforeAll(() => {
    db = createDb(url!, { max: 2 });
  });

  afterAll(async () => {
    if (learnerIds.length > 0) {
      await db.delete(learnerAdaptiveProfiles).where(inArray(learnerAdaptiveProfiles.learnerId, learnerIds));
      await db.delete(learners).where(inArray(learners.id, learnerIds));
    }
    if (tenantIds.length > 0) {
      await db.delete(users).where(inArray(users.tenantId, tenantIds));
      await db.delete(tenants).where(inArray(tenants.id, tenantIds));
    }
    await db.$client?.end?.({ timeout: 2 });
  });

  it("finds the approved revision beneath more than ten newer pending/superseded revisions", async () => {
    const { tenantId, learnerId } = await newLearner();
    const [approved] = await db
      .insert(learnerAdaptiveProfiles)
      .values(revision(tenantId, learnerId, 1, "approved", "baseline"))
      .returning();
    // v2..v13: twelve newer non-approved rows, alternating statuses; v13 is
    // the newest pending one.
    const newer = Array.from({ length: 12 }, (_, i) =>
      revision(tenantId, learnerId, i + 2, i % 2 === 0 ? "superseded" : "pending_review"),
    );
    await db.insert(learnerAdaptiveProfiles).values(newer);

    // The historic window (10 newest of any status) holds no approved row.
    const window: Array<{ reviewStatus: string }> = await db
      .select({ reviewStatus: learnerAdaptiveProfiles.reviewStatus })
      .from(learnerAdaptiveProfiles)
      .where(eq(learnerAdaptiveProfiles.learnerId, learnerId))
      .orderBy(desc(learnerAdaptiveProfiles.profileVersion))
      .limit(10);
    expect(window.some((r) => r.reviewStatus === "approved")).toBe(false);

    const governing = await selectGoverningRevision(db, { tenantId, learnerId });
    expect(governing?.id).toBe(approved.id);
    expect(governing?.profileVersion).toBe(1);
    expect(governing?.reviewStatus).toBe("approved");

    const ctx = await selectNewerRevisionContext(db, { tenantId, learnerId, governingVersion: 1 });
    expect(ctx.newestPending?.profileVersion).toBe(13);
    expect(ctx.newestPending?.createdAt).toBeInstanceOf(Date);
    expect(ctx.newerNonGoverningCount).toBe(12);
  });

  it("a newer pending revision never displaces the governing one; a newer approved one does", async () => {
    const { tenantId, learnerId } = await newLearner();
    const [v1] = await db
      .insert(learnerAdaptiveProfiles)
      .values(revision(tenantId, learnerId, 1, "approved", "baseline"))
      .returning();
    const [v2] = await db
      .insert(learnerAdaptiveProfiles)
      .values(revision(tenantId, learnerId, 2, "pending_review"))
      .returning();

    expect((await selectGoverningRevision(db, { tenantId, learnerId }))?.id).toBe(v1.id);
    const ctx = await selectNewerRevisionContext(db, { tenantId, learnerId, governingVersion: 1 });
    expect(ctx.newestPending?.id).toBe(v2.id);
    expect(ctx.newerNonGoverningCount).toBe(1);

    const [v3] = await db
      .insert(learnerAdaptiveProfiles)
      .values(revision(tenantId, learnerId, 3, "approved", "recommendation_effect"))
      .returning();
    expect((await selectGoverningRevision(db, { tenantId, learnerId }))?.id).toBe(v3.id);
    // Nothing is newer than the new head.
    expect(await selectNewerRevisionContext(db, { tenantId, learnerId, governingVersion: 3 })).toEqual({
      newestPending: null,
      newerNonGoverningCount: 0,
    });
  });

  it("is tenant-scoped: the same learner_id under another tenant never leaks", async () => {
    const { tenantId, learnerId } = await newLearner();
    const foreignTenant = randomUUID();
    const [own] = await db
      .insert(learnerAdaptiveProfiles)
      .values(revision(tenantId, learnerId, 1, "approved", "baseline"))
      .returning();
    // Foreign rows are NEWER on both axes: an approved v5 and a pending v6.
    await db
      .insert(learnerAdaptiveProfiles)
      .values([
        revision(foreignTenant, learnerId, 5, "approved"),
        revision(foreignTenant, learnerId, 6, "pending_review"),
      ]);

    expect((await selectGoverningRevision(db, { tenantId, learnerId }))?.id).toBe(own.id);
    expect(await selectNewerRevisionContext(db, { tenantId, learnerId, governingVersion: 1 })).toEqual({
      newestPending: null,
      newerNonGoverningCount: 0,
    });
    // The foreign tenant sees NOTHING for this learner — not even rows
    // inserted under its own tenant id: the learner belongs to another
    // tenant, so the discovery gate (0433) fails closed before any profile
    // row is considered. Stronger than the old row-level scoping, which let
    // a tenant read synthetic profile rows for someone else's learner.
    expect(await selectGoverningRevision(db, { tenantId: foreignTenant, learnerId })).toBeNull();
  });

  it("no approved revision → null, and pending revisions are still reported", async () => {
    const { tenantId, learnerId } = await newLearner();
    await db
      .insert(learnerAdaptiveProfiles)
      .values([revision(tenantId, learnerId, 1, "superseded"), revision(tenantId, learnerId, 2, "pending_review")]);

    expect(await selectGoverningRevision(db, { tenantId, learnerId })).toBeNull();
    const ctx = await selectNewerRevisionContext(db, { tenantId, learnerId, governingVersion: 0 });
    expect(ctx.newestPending?.profileVersion).toBe(2);
    expect(ctx.newerNonGoverningCount).toBe(2);
  });

  it("reports the newest pending revision and the count from ONE snapshot: an approval between reads never splits them", async () => {
    const { tenantId, learnerId } = await newLearner();
    await db.insert(learnerAdaptiveProfiles).values(revision(tenantId, learnerId, 1, "approved", "baseline"));
    const [pending] = await db
      .insert(learnerAdaptiveProfiles)
      .values(revision(tenantId, learnerId, 2, "pending_review"))
      .returning();

    // A professional approves the pending revision right after the FIRST
    // statement the selector issues completes — the interleaving that made
    // the two-query read report a pending revision while counting none.
    let approvals = 0;
    const approveOnce = async () => {
      if (approvals++ > 0) return;
      await db
        .update(learnerAdaptiveProfiles)
        .set({ reviewStatus: "approved" })
        .where(eq(learnerAdaptiveProfiles.id, pending.id));
    };
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    const afterEachStatement = (builder: any): any =>
      new Proxy(builder, {
        get(target, prop) {
          const value = Reflect.get(target, prop, target);
          if (prop === "then") {
            // eslint-disable-next-line @typescript-eslint/no-explicit-any
            return (resolve: any, reject: any) =>
              target.then(async (rows: unknown) => (await approveOnce(), rows)).then(resolve, reject);
          }
          if (typeof value !== "function") return value;
          return (...args: unknown[]) => {
            const next = value.apply(target, args);
            return next !== null && typeof next === "object" ? afterEachStatement(next) : next;
          };
        },
      });
    const racing = new Proxy(db, {
      get(target, prop) {
        const value = Reflect.get(target, prop, target);
        return prop === "select" ? (...args: unknown[]) => afterEachStatement(value.apply(target, args)) : value;
      },
    });

    const ctx = await selectNewerRevisionContext(racing, { tenantId, learnerId, governingVersion: 1 });
    expect(approvals).toBeGreaterThan(0);
    // The one snapshot preceded the approval: pending, and counted.
    expect(ctx.newestPending?.id).toBe(pending.id);
    expect(ctx.newerNonGoverningCount).toBe(1);
    // After it, the snapshot sees neither.
    expect(await selectNewerRevisionContext(db, { tenantId, learnerId, governingVersion: 1 })).toEqual({
      newestPending: null,
      newerNonGoverningCount: 0,
    });
  });

  it("the newest pending revision is reported even when a newer superseded row is the newest non-approved one", async () => {
    const { tenantId, learnerId } = await newLearner();
    await db.insert(learnerAdaptiveProfiles).values([
      revision(tenantId, learnerId, 1, "approved", "baseline"),
      revision(tenantId, learnerId, 2, "pending_review"),
      revision(tenantId, learnerId, 3, "superseded"),
    ]);
    const ctx = await selectNewerRevisionContext(db, { tenantId, learnerId, governingVersion: 1 });
    expect(ctx.newestPending?.profileVersion).toBe(2);
    expect(ctx.newerNonGoverningCount).toBe(2);
    // Only superseded rows above the head: counted, nothing pending.
    expect(await selectNewerRevisionContext(db, { tenantId, learnerId, governingVersion: 2 })).toEqual({
      newestPending: null,
      newerNonGoverningCount: 1,
    });
  });

  it("selectNewestPendingRevision matches the context's newestPending in one query, without the COUNT", async () => {
    const { tenantId, learnerId } = await newLearner();
    const foreignTenant = randomUUID();
    await db.insert(learnerAdaptiveProfiles).values([
      revision(tenantId, learnerId, 1, "approved", "baseline"),
      revision(tenantId, learnerId, 2, "pending_review"),
      revision(tenantId, learnerId, 3, "superseded"),
      revision(tenantId, learnerId, 4, "pending_review"),
      revision(tenantId, learnerId, 5, "superseded"),
      // Newer, pending, same learner id — but another tenant's row.
      revision(foreignTenant, learnerId, 9, "pending_review"),
    ]);

    // A private drizzle handle whose logger records every statement issued.
    const statements: string[] = [];
    const client = postgres(url!, { max: 1, onnotice: () => {} });
    const logged = drizzle(client, { logger: { logQuery: (query: string) => statements.push(query) } });
    try {
      const pending = await selectNewestPendingRevision(logged, { tenantId, learnerId, governingVersion: 1 });
      expect(statements).toHaveLength(1);
      expect(statements[0]).not.toMatch(/count\(/i);
      expect(pending?.profileVersion).toBe(4);
      expect(pending?.createdAt).toBeInstanceOf(Date);

      const ctx = await selectNewerRevisionContext(db, { tenantId, learnerId, governingVersion: 1 });
      expect(pending).toEqual(ctx.newestPending);
      expect(ctx.newerNonGoverningCount).toBe(4);

      // Nothing pending above a head that is above every pending row.
      expect(await selectNewestPendingRevision(logged, { tenantId, learnerId, governingVersion: 4 })).toBeNull();
    } finally {
      await client.end({ timeout: 2 });
    }
  });

  it("selectRevisionForBaselineSession finds the session's own revision, tenant-scoped; null when unlinked", async () => {
    const { tenantId, learnerId } = await newLearner();
    const sessionId = randomUUID();
    const [own] = await db
      .insert(learnerAdaptiveProfiles)
      .values({ ...revision(tenantId, learnerId, 1, "approved", "baseline"), sourceBaselineSessionId: sessionId })
      .returning();
    // Newer rows of every kind: the session's revision is still the answer —
    // never "the latest of any status".
    await db.insert(learnerAdaptiveProfiles).values([
      revision(tenantId, learnerId, 2, "pending_review"),
      revision(tenantId, learnerId, 3, "approved", "recommendation_effect"),
    ]);

    expect((await selectRevisionForBaselineSession(db, { tenantId, learnerId, sessionId }))?.id).toBe(own.id);
    // Another tenant's scope never sees it, and an unlinked session is null.
    expect(await selectRevisionForBaselineSession(db, { tenantId: randomUUID(), learnerId, sessionId })).toBeNull();
    expect(
      await selectRevisionForBaselineSession(db, { tenantId, learnerId, sessionId: randomUUID() }),
    ).toBeNull();
  });
});
