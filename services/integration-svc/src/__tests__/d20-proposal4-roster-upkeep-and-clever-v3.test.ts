import { describe, it, expect } from "vitest";
import crypto from "node:crypto";
import { and, eq } from "drizzle-orm";
import {
  createDb,
  closeDb,
  tenants,
  integrationConnections,
  rosterEntityLinks,
  rosterSyncSchedules,
} from "@aivo/db";
import { fetchAllClever, mapCleverUser } from "../connectors/clever/index.js";
import {
  listDueRosterUpkeepSchedules,
  reconcileRosterEntityLinks,
  recordRosterUpkeepResult,
} from "../services/roster-reconcile.js";
import { dbSuiteSkip } from "./helpers/db-gate.js";

const DATABASE_URL = process.env.DATABASE_URL;
const SKIP = dbSuiteSkip(); // skips without a DB; FAILS without one under AIVO_REQUIRE_DB_CERTIFICATION=1

describe("D20 Phase B Proposal 4: Clever v3.0 roles shape, 429/paging/timeout, and nightly roster reconcile", () => {
  it("mapCleverUser reads v3.0 nested roles.{student,teacher,staff} fields (grade, school, schools, sis_id, credentials)", () => {
    const student = mapCleverUser({
      id: "stu-v3-1",
      email: "maya@district.edu",
      name: { first: "Maya", last: "Rivera" },
      roles: {
        student: {
          school: "sch-1",
          schools: ["sch-1", "sch-2"],
          grade: "5",
          sis_id: "SIS-5001",
          credentials: { district_username: "mrivera" },
        },
      },
    });
    expect(student.primaryRole).toBe("student");
    expect(student.grades).toEqual(["5"]);
    expect(student.orgSourcedIds).toEqual(["sch-1", "sch-2"]);
    expect(student.identifiers).toEqual({ sis: "SIS-5001" });
    expect(student.username).toBe("mrivera");

    const teacher = mapCleverUser({
      id: "tch-v3-1",
      email: "chen@district.edu",
      name: { first: "Elena", last: "Chen" },
      roles: {
        teacher: {
          school: "sch-1",
          sis_id: "SIS-T-9",
          credentials: { district_username: "echen" },
        },
      },
    });
    expect(teacher.primaryRole).toBe("teacher");
    expect(teacher.orgSourcedIds).toEqual(["sch-1"]);
    expect(teacher.identifiers).toEqual({ sis: "SIS-T-9" });
    expect(teacher.username).toBe("echen");
  });

  it("fetchAllClever honors 429 Retry-After, passes timeout AbortSignal, and follows links[rel=next]", async () => {
    const slept: number[] = [];
    const seenSignals: boolean[] = [];
    let page1Calls = 0;

    const fakeFetch: typeof fetch = async (input: any, init?: RequestInit) => {
      seenSignals.push(Boolean(init?.signal));
      const url = String(input);
      if (!url.includes("starting_after=u1")) {
        page1Calls++;
        if (page1Calls === 1) {
          return new Response("rate limited", {
            status: 429,
            headers: { "retry-after": "1" },
          });
        }
        return new Response(
          JSON.stringify({
            data: [{ data: { id: "u1" } }],
            links: [{ rel: "next", uri: "/v3.0/users?limit=100&starting_after=u1" }],
          }),
          { status: 200, headers: { "content-type": "application/json" } },
        );
      }
      return new Response(
        JSON.stringify({
          data: [{ data: { id: "u2" } }],
          links: [],
        }),
        { status: 200, headers: { "content-type": "application/json" } },
      );
    };

    const rows = await fetchAllClever(
      {
        token: "tok-test",
        pageSize: 100,
        timeoutMs: 5000,
        sleepFn: async (ms) => {
          slept.push(ms);
        },
      },
      "/v3.0/users",
      fakeFetch,
    );

    expect(rows.map((r) => r.id)).toEqual(["u1", "u2"]);
    expect(slept).toEqual([1000]);
    expect(seenSignals.every(Boolean)).toBe(true);
  });

  it.skipIf(SKIP)(
    "real Postgres: reconcile soft-deletes after 2 absent runs, reactivates on return, aborts >50% anomaly, isolates tenants, and advances upkeep schedules",
    async () => {
      const db = createDb(DATABASE_URL!);
      const suffix = crypto.randomUUID().slice(0, 8);
      const [tenantA] = await db.insert(tenants).values({ name: `D20 P4 A ${suffix}` } as any).returning();
      const [tenantB] = await db.insert(tenants).values({ name: `D20 P4 B ${suffix}` } as any).returning();

      const [connA] = await db
        .insert(integrationConnections)
        .values({
          tenantId: tenantA.id,
          connectorId: "clever",
          connectorName: "Clever",
          connectorType: "sis",
          status: "active",
          config: {},
        } as any)
        .returning();

      await db.insert(rosterEntityLinks).values([
        { tenantId: tenantA.id, provider: "clever", entityKind: "terms", sourcedId: "cls-1", status: "active" },
        { tenantId: tenantA.id, provider: "clever", entityKind: "terms", sourcedId: "cls-2", status: "active" },
        { tenantId: tenantA.id, provider: "clever", entityKind: "terms", sourcedId: "cls-3", status: "active" },
        // Other tenant with identical provider + sourcedId must stay untouched
        { tenantId: tenantB.id, provider: "clever", entityKind: "terms", sourcedId: "cls-3", status: "active" },
      ] as any);

      const [sched] = await db
        .insert(rosterSyncSchedules)
        .values({
          tenantId: tenantA.id,
          connectionId: connA.id,
          enabled: true,
          cadenceHours: 24,
          nextRunAt: new Date(Date.now() - 60_000),
        })
        .returning();

      try {
        // 1. Anomaly guard: empty snapshot (>50% drop) aborts and keeps all 3 active
        const anomaly = await reconcileRosterEntityLinks(db, {
          tenantId: tenantA.id,
          provider: "clever",
          runId: crypto.randomUUID(),
          seenKeys: [],
        });
        expect(anomaly.abortedAnomaly).toBe(true);
        expect(anomaly.softDeletedCount).toBe(0);

        // 2. Run 1: cls-3 missing (1/3 = 33% <= 50%) -> marked absent (count=1), NOT soft-deleted yet
        const r1 = await reconcileRosterEntityLinks(db, {
          tenantId: tenantA.id,
          provider: "clever",
          runId: crypto.randomUUID(),
          seenKeys: [
            { entityKind: "terms", sourcedId: "cls-1" },
            { entityKind: "terms", sourcedId: "cls-2" },
          ],
        });
        expect(r1.abortedAnomaly).toBe(false);
        expect(r1.markedAbsentCount).toBe(1);
        expect(r1.softDeletedCount).toBe(0);

        // 3. Run 2: cls-3 still missing -> soft-deleted (status = 'inactive', deactivatedAt set)
        const r2 = await reconcileRosterEntityLinks(db, {
          tenantId: tenantA.id,
          provider: "clever",
          runId: crypto.randomUUID(),
          seenKeys: [
            { entityKind: "terms", sourcedId: "cls-1" },
            { entityKind: "terms", sourcedId: "cls-2" },
          ],
        });
        expect(r2.softDeletedCount).toBe(1);
        expect(r2.softDeletedKeys).toEqual([{ entityKind: "terms", sourcedId: "cls-3" }]);

        // Tenant B's cls-3 is STILL active!
        const [tenantBRow] = await db
          .select()
          .from(rosterEntityLinks)
          .where(and(eq(rosterEntityLinks.tenantId, tenantB.id), eq(rosterEntityLinks.sourcedId, "cls-3")));
        expect(tenantBRow.status).toBe("active");
        expect(tenantBRow.absentConsecutiveRuns).toBe(0);

        // 4. Run 3: cls-3 returns -> automatically reactivated
        const r3 = await reconcileRosterEntityLinks(db, {
          tenantId: tenantA.id,
          provider: "clever",
          runId: crypto.randomUUID(),
          seenKeys: [
            { entityKind: "terms", sourcedId: "cls-1" },
            { entityKind: "terms", sourcedId: "cls-2" },
            { entityKind: "terms", sourcedId: "cls-3" },
          ],
        });
        expect(r3.reactivatedCount).toBe(1);

        // 5. Nightly schedule due check + result update advances nextRunAt
        const due = await listDueRosterUpkeepSchedules(db);
        expect(due.some((s: any) => s.id === sched.id)).toBe(true);
        const updated = await recordRosterUpkeepResult(db, {
          scheduleId: sched.id,
          tenantId: tenantA.id,
          status: "ok",
          summary: { reactivated: r3.reactivatedCount },
          cadenceHours: 24,
        });
        expect(updated.lastRunStatus).toBe("ok");
        expect(updated.consecutiveFailures).toBe(0);
        expect(updated.nextRunAt.getTime()).toBeGreaterThan(Date.now());
      } finally {
        await db.delete(rosterSyncSchedules).where(eq(rosterSyncSchedules.tenantId, tenantA.id)).catch(() => {});
        await db.delete(rosterEntityLinks).where(eq(rosterEntityLinks.tenantId, tenantA.id)).catch(() => {});
        await db.delete(rosterEntityLinks).where(eq(rosterEntityLinks.tenantId, tenantB.id)).catch(() => {});
        await db.delete(integrationConnections).where(eq(integrationConnections.tenantId, tenantA.id)).catch(() => {});
        await db.delete(tenants).where(eq(tenants.id, tenantA.id)).catch(() => {});
        await db.delete(tenants).where(eq(tenants.id, tenantB.id)).catch(() => {});
        await closeDb(db);
      }
    },
  );
});
