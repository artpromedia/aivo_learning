/**
 * FX08 §5.1 — readSummerBridgeOptIn / writeSummerBridgeOptIn against REAL
 * Postgres. They write and read the two columns brain-svc's resolver reads
 * (`learners.curriculum_alignment.summer_bridge_opt_in` and every ACTIVE
 * `learner_pacing_plans.opt_in_summer_bridge`), with brain's one OR rule.
 *
 * What each case proves:
 *   - set / clear land in both columns, only for this learner's ACTIVE plans;
 *   - the jsonb write is a merge: other curriculum_alignment keys survive,
 *     including one a concurrent writer commits while the write is blocked
 *     (a read-modify-write would erase it);
 *   - the read is brain's rule: explicit `true` OR an opted-in active plan;
 *     a non-boolean value or an archived plan never opts in.
 *
 * Needs a migrated database (AIVO_TEST_DATABASE_URL, then DATABASE_URL);
 * skips without one, fails under AIVO_REQUIRE_DB_CERTIFICATION=1.
 */
import { randomUUID } from "node:crypto";
import { afterAll, beforeAll, beforeEach, describe, expect, it } from "vitest";
import { eq, inArray, sql } from "drizzle-orm";
import { createDb } from "../index.js";
import { readSummerBridgeOptIn, writeSummerBridgeOptIn } from "../holiday-learning.js";
import { learnerPacingPlans, learners, tenants, users } from "../schema/index.js";

const url = process.env.AIVO_TEST_DATABASE_URL || process.env.DATABASE_URL;
if (!url && process.env.AIVO_REQUIRE_DB_CERTIFICATION === "1") {
  throw new Error(
    "AIVO_REQUIRE_DB_CERTIFICATION=1 but neither AIVO_TEST_DATABASE_URL nor DATABASE_URL is set — the summer-bridge opt-in suite must execute, not skip",
  );
}

/** Keys assessment-svc keeps on the same column; a summer-bridge write must never drop them. */
const ASSESSMENT_KEYS = { grade_band: "3-5", delivery_level: "4", delivery_levels: { math: "4", ela: "3" } };

describe.runIf(!!url)("summer-bridge opt-in helpers (live Postgres)", () => {
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  let db: any;
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  let holder: any;
  let tenantId: string;
  let learnerId: string;
  let otherLearnerId: string;
  const userIds: string[] = [];
  let activeMath: string;
  let activeEla: string;
  let archived: string;
  let otherActive: string;

  async function alignmentOf(id: string): Promise<Record<string, unknown> | null> {
    const [row] = await db
      .select({ a: learners.curriculumAlignment })
      .from(learners)
      .where(eq(learners.id, id));
    return (row?.a ?? null) as Record<string, unknown> | null;
  }

  async function planOpt(id: string): Promise<boolean> {
    const [row] = await db
      .select({ o: learnerPacingPlans.optInSummerBridge })
      .from(learnerPacingPlans)
      .where(eq(learnerPacingPlans.id, id));
    return row.o as boolean;
  }

  async function setPlan(id: string, opt: boolean) {
    await db.update(learnerPacingPlans).set({ optInSummerBridge: opt }).where(eq(learnerPacingPlans.id, id));
  }

  async function setAlignment(id: string, value: unknown) {
    await db
      .update(learners)
      .set({ curriculumAlignment: sql`${JSON.stringify(value)}::jsonb` })
      .where(eq(learners.id, id));
  }

  async function newLearner(name: string): Promise<string> {
    const [learnerUser] = await db
      .insert(users)
      .values({ tenantId, email: `l-${randomUUID()}@example.test`, name, role: "LEARNER" })
      .returning();
    userIds.push(learnerUser.id);
    const [learner] = await db
      .insert(learners)
      .values({ tenantId, userId: learnerUser.id, parentId: userIds[0], name })
      .returning();
    return learner.id as string;
  }

  async function newPlan(forLearner: string, subject: string, status: "active" | "archived"): Promise<string> {
    const [plan] = await db
      .insert(learnerPacingPlans)
      .values({ tenantId, learnerId: forLearner, subject, status, planStart: "2026-08-17" })
      .returning({ id: learnerPacingPlans.id });
    return plan.id as string;
  }

  beforeAll(async () => {
    db = createDb(url!);
    holder = createDb(url!, { max: 1 });
    const [tenant] = await db
      .insert(tenants)
      .values({ name: `summer-bridge-${randomUUID()}`, type: "B2C_FAMILY" })
      .returning();
    tenantId = tenant.id;
    const [parent] = await db
      .insert(users)
      .values({ tenantId, email: `p-${randomUUID()}@example.test`, name: "Parent", role: "PARENT" })
      .returning();
    userIds.push(parent.id);
    learnerId = await newLearner("Learner");
    otherLearnerId = await newLearner("Sibling");
    activeMath = await newPlan(learnerId, "math", "active");
    activeEla = await newPlan(learnerId, "ela", "active");
    archived = await newPlan(learnerId, "science", "archived");
    otherActive = await newPlan(otherLearnerId, "math", "active");
  });

  beforeEach(async () => {
    await setAlignment(learnerId, ASSESSMENT_KEYS);
    await setAlignment(otherLearnerId, { ...ASSESSMENT_KEYS, summer_bridge_opt_in: false });
    for (const id of [activeMath, activeEla, archived, otherActive]) await setPlan(id, false);
  });

  afterAll(async () => {
    if (!db) return;
    await db.delete(learnerPacingPlans).where(inArray(learnerPacingPlans.learnerId, [learnerId, otherLearnerId]));
    await db.delete(learners).where(inArray(learners.id, [learnerId, otherLearnerId]));
    await db.delete(users).where(inArray(users.id, userIds));
    await db.delete(tenants).where(inArray(tenants.id, [tenantId]));
    await holder?.$client?.end?.();
    await db?.$client?.end?.();
  });

  it("a learner who never chose reads off with no explicit value; an opted-in ARCHIVED plan never counts", async () => {
    await setPlan(archived, true);
    expect(await readSummerBridgeOptIn(db, learnerId)).toEqual({ on: false, explicit: null, anyActivePlan: false });
  });

  it("set true: the key is merged in beside assessment-svc's keys, every ACTIVE plan of this learner only", async () => {
    expect(await writeSummerBridgeOptIn(db, learnerId, true)).toEqual({ plansUpdated: 2 });
    expect(await alignmentOf(learnerId)).toEqual({ ...ASSESSMENT_KEYS, summer_bridge_opt_in: true });
    expect(await planOpt(activeMath)).toBe(true);
    expect(await planOpt(activeEla)).toBe(true);
    expect(await planOpt(archived)).toBe(false);
    // The sibling is untouched.
    expect(await planOpt(otherActive)).toBe(false);
    expect(await alignmentOf(otherLearnerId)).toEqual({ ...ASSESSMENT_KEYS, summer_bridge_opt_in: false });
    expect(await readSummerBridgeOptIn(db, learnerId)).toEqual({ on: true, explicit: true, anyActivePlan: true });
  });

  it("set false: both columns false", async () => {
    await writeSummerBridgeOptIn(db, learnerId, true);
    expect(await writeSummerBridgeOptIn(db, learnerId, false)).toEqual({ plansUpdated: 2 });
    expect(await alignmentOf(learnerId)).toEqual({ ...ASSESSMENT_KEYS, summer_bridge_opt_in: false });
    expect(await planOpt(activeMath)).toBe(false);
    expect(await planOpt(activeEla)).toBe(false);
    expect(await readSummerBridgeOptIn(db, learnerId)).toEqual({ on: false, explicit: false, anyActivePlan: false });
  });

  it("clear (null): the key is removed, the other keys stay, active plans go false — back to the platform default off", async () => {
    await writeSummerBridgeOptIn(db, learnerId, true);
    expect(await writeSummerBridgeOptIn(db, learnerId, null)).toEqual({ plansUpdated: 2 });
    const alignment = await alignmentOf(learnerId);
    expect(alignment).toEqual(ASSESSMENT_KEYS);
    expect(alignment).not.toHaveProperty("summer_bridge_opt_in");
    expect(await planOpt(activeMath)).toBe(false);
    expect(await planOpt(activeEla)).toBe(false);
    expect(await readSummerBridgeOptIn(db, learnerId)).toEqual({ on: false, explicit: null, anyActivePlan: false });
  });

  it("brain's OR rule: an explicit false with one opted-in active plan still reads on", async () => {
    await setAlignment(learnerId, { ...ASSESSMENT_KEYS, summer_bridge_opt_in: false });
    await setPlan(activeEla, true);
    expect(await readSummerBridgeOptIn(db, learnerId)).toEqual({ on: true, explicit: false, anyActivePlan: true });
  });

  it("a non-boolean stored value is not an opt-in (brain reads `is True`)", async () => {
    await setAlignment(learnerId, { ...ASSESSMENT_KEYS, summer_bridge_opt_in: "true" });
    expect(await readSummerBridgeOptIn(db, learnerId)).toEqual({ on: false, explicit: null, anyActivePlan: false });
    await setAlignment(learnerId, { ...ASSESSMENT_KEYS, summer_bridge_opt_in: 1 });
    expect(await readSummerBridgeOptIn(db, learnerId)).toEqual({ on: false, explicit: null, anyActivePlan: false });
  });

  it("a NULL or non-object column: a set writes an object, a clear leaves it alone", async () => {
    await db.update(learners).set({ curriculumAlignment: null }).where(eq(learners.id, learnerId));
    await writeSummerBridgeOptIn(db, learnerId, null);
    expect(await alignmentOf(learnerId)).toBeNull();
    await writeSummerBridgeOptIn(db, learnerId, true);
    expect(await alignmentOf(learnerId)).toEqual({ summer_bridge_opt_in: true });
    await setAlignment(learnerId, ["legacy"]);
    await writeSummerBridgeOptIn(db, learnerId, null);
    expect(await alignmentOf(learnerId)).toEqual(["legacy"]);
    await writeSummerBridgeOptIn(db, learnerId, false);
    expect(await alignmentOf(learnerId)).toEqual({ summer_bridge_opt_in: false });
  });

  it("an unknown learner reads off and writes nothing", async () => {
    const ghost = randomUUID();
    expect(await readSummerBridgeOptIn(db, ghost)).toEqual({ on: false, explicit: null, anyActivePlan: false });
    expect(await writeSummerBridgeOptIn(db, ghost, true)).toEqual({ plansUpdated: 0 });
    expect(await planOpt(activeMath)).toBe(false);
  });

  it("refuses a value that is not true, false or null, and writes nothing", async () => {
    await expect(writeSummerBridgeOptIn(db, learnerId, "on" as unknown as boolean)).rejects.toThrow(TypeError);
    expect(await alignmentOf(learnerId)).toEqual(ASSESSMENT_KEYS);
    expect(await planOpt(activeMath)).toBe(false);
  });

  it("commits with the caller's transaction: a rolled-back transaction leaves both columns unchanged", async () => {
    await expect(
      db.transaction(async (tx: unknown) => {
        await writeSummerBridgeOptIn(tx, learnerId, true);
        throw new Error("rollback");
      }),
    ).rejects.toThrow("rollback");
    expect(await alignmentOf(learnerId)).toEqual(ASSESSMENT_KEYS);
    expect(await planOpt(activeMath)).toBe(false);
    expect(await planOpt(activeEla)).toBe(false);
  });

  it("is a merge, not a read-modify-write: a key another writer commits while the write waits survives", async () => {
    let release!: () => void;
    const held = new Promise<void>((resolve) => (release = resolve));
    let holderPid!: number;
    let locked!: () => void;
    const lockTaken = new Promise<void>((resolve) => (locked = resolve));
    // assessment-svc's merge, held open on the learner row.
    const concurrent = holder.transaction(async (tx: { execute: (q: unknown) => Promise<unknown> }) => {
      const [pidRow] = (await tx.execute(sql`select pg_backend_pid() as pid`)) as Array<{ pid: number }>;
      holderPid = Number(pidRow.pid);
      await tx.execute(
        sql`update learners set curriculum_alignment = coalesce(curriculum_alignment, '{}'::jsonb)
              || '{"delivery_levels": {"math": "5", "ela": "3"}}'::jsonb
            where id = ${learnerId}`,
      );
      locked();
      await held;
    });
    await lockTaken;
    const write = writeSummerBridgeOptIn(db, learnerId, true);
    // Wait until the write is really blocked behind the holder's row lock.
    let blocked = false;
    for (let i = 0; i < 200 && !blocked; i += 1) {
      const rows = (await db.execute(
        sql`select count(*)::int as n from pg_stat_activity where ${holderPid} = any(pg_blocking_pids(pid))`,
      )) as Array<{ n: number }>;
      blocked = Number(rows[0]?.n ?? 0) > 0;
      if (!blocked) await new Promise((resolve) => setTimeout(resolve, 25));
    }
    expect(blocked).toBe(true);
    release();
    await concurrent;
    expect(await write).toEqual({ plansUpdated: 2 });
    expect(await alignmentOf(learnerId)).toEqual({
      ...ASSESSMENT_KEYS,
      delivery_levels: { math: "5", ela: "3" },
      summer_bridge_opt_in: true,
    });
  });
});
