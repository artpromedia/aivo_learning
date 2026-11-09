import { describe, it, expect, beforeEach } from "vitest";
import { and, eq } from "drizzle-orm";
import { createTestDb, type Db } from "../db/client";
import { seed } from "../db/seed";
import * as s from "../db/schema";
import { DEFAULT_TENANT_ID as T, type Actor } from "../core/rbac";
import { getMasterBrain, listClones, getPipeline, decideImprovement } from "../services/brain/admin";
import { TUTORS } from "../brain/tutors";

const admin: Actor = { id: "ppl-okafor", role: "district_admin", tenantId: T };
const otherTenant: Actor = { id: "ppl-okafor", role: "district_admin", tenantId: "tenant-other" };

let db: Db;
beforeEach(async () => { db = await createTestDb(); await seed(db); });

async function freshImprovement(changeTo = "15 min/day") {
  const [row] = await db.insert(s.brainImprovements).values({
    tenantId: T, learnerId: "liam", domain: "RF.3.3", text: "raise target", changeFrom: "10 min/day",
    changeTo, signal: "4 probes above aim line", audience: "parent", status: "open",
  }).returning();
  return row;
}

describe("master brain", () => {
  it("reports domains + active clones + the domain map", async () => {
    const m = await getMasterBrain(db, admin);
    expect(m.domains).toBe(Object.keys(TUTORS).length);
    expect(m.domainList.length).toBe(m.domains);
    expect(m.activeClones).toBeGreaterThanOrEqual(1); // liam clone is seeded
    expect(typeof m.skillsMapped).toBe("number");
    expect(m.modelVersion).toBeTruthy();
  });
});

describe("clone fleet", () => {
  it("lists clones with mastery + pending recs, tenant-scoped", async () => {
    const fleet = await listClones(db, admin);
    const liam = fleet.find((c) => c.learnerId === "liam");
    expect(liam).toBeTruthy();
    expect(liam!.pendingRecs).toBe(2); // two open improvements seeded for liam
    expect(liam!.masteryPct).toBeGreaterThan(0);
    expect(liam!.masteryPct).toBeLessThanOrEqual(100);
    expect(await listClones(db, otherTenant)).toHaveLength(0);
  });
});

describe("improvement pipeline", () => {
  it("computes stage counts + queue with open items first", async () => {
    const p = await getPipeline(db, admin);
    expect(p.stages.proposed).toBe(4);
    expect(p.stages.decided).toBe(2); // noah approved + zoe amended
    expect(p.stages.merged).toBe(2);
    expect(p.queue.length).toBe(4);
    expect(p.queue[0].status).toBe("open");
  });

  it("seeded proposals stay open until a human decides (never auto-applies)", async () => {
    const liam = (await getPipeline(db, admin)).queue.filter((q) => q.learnerId === "liam");
    expect(liam.length).toBe(2);
    expect(liam.every((q) => q.status === "open")).toBe(true);
  });
});

describe("decide — approve / amend / deny", () => {
  it("approve applies the proposed value, bumps the clone + writes a snapshot + trace + audit", async () => {
    const [before] = await db.select().from(s.brainStates).where(and(eq(s.brainStates.tenantId, T), eq(s.brainStates.learnerId, "liam")));
    const imp = await freshImprovement();
    const r = await decideImprovement(db, admin, imp.id, { decision: "approve" });
    expect(r!.status).toBe("approved");
    expect(r!.appliedValue).toBe("15 min/day");

    const [after] = await db.select().from(s.brainStates).where(eq(s.brainStates.id, before.id));
    expect(after.version).toBe(before.version + 1);
    expect((await db.select().from(s.brainStateSnapshots).where(eq(s.brainStateSnapshots.learnerId, "liam"))).length).toBeGreaterThan(0);
    expect((await db.select().from(s.decisionTraces).where(eq(s.decisionTraces.learnerId, "liam"))).length).toBeGreaterThan(0);
    expect((await db.select().from(s.auditEvents).where(and(eq(s.auditEvents.tenantId, T), eq(s.auditEvents.action, "decide_brain_improvement")))).length).toBeGreaterThan(0);
  });

  it("amend stores the human-edited value (not the proposed one)", async () => {
    const imp = await freshImprovement();
    const r = await decideImprovement(db, admin, imp.id, { decision: "amend", amendedValue: "12 min/day" });
    expect(r!.status).toBe("amended");
    expect(r!.appliedValue).toBe("12 min/day");
  });

  it("deny does not apply (no clone version bump)", async () => {
    const [before] = await db.select().from(s.brainStates).where(and(eq(s.brainStates.tenantId, T), eq(s.brainStates.learnerId, "liam")));
    const imp = await freshImprovement();
    const r = await decideImprovement(db, admin, imp.id, { decision: "deny" });
    expect(r!.status).toBe("denied");
    expect(r!.appliedValue).toBe("");
    const [after] = await db.select().from(s.brainStates).where(eq(s.brainStates.id, before.id));
    expect(after.version).toBe(before.version);
  });

  it("will not act on another tenant's improvement", async () => {
    const imp = await freshImprovement();
    expect(await decideImprovement(db, otherTenant, imp.id, { decision: "approve" })).toBeNull();
  });
});
