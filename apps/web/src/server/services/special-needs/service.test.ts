import { describe, it, expect, beforeEach } from "vitest";
import { and, eq } from "drizzle-orm";
import { createTestDb, type Db } from "../../db/client";
import { seed } from "../../db/seed";
import * as s from "../../db/schema";
import { DEFAULT_TENANT_ID as T, type Actor } from "../../core/rbac";
import { getSpecialNeeds, recordSpecialNeeds, isOldSeedPlan } from "./service";
import { READING_SEQUENCE, PRACTICE_PER_ITEM } from "./reading-sequence";

const liamSelf: Actor = { id: "liam", role: "learner", tenantId: T };
const teacher: Actor = { id: "ppl-alvarez", role: "teacher", tenantId: T };
const otherTenantTeacher: Actor = { id: "ppl-alvarez", role: "teacher", tenantId: "tenant-other" };
// D. Reyes, SLP provides Liam's speech service (seed iep_services svc2) and serves no other learner.
const therapist: Actor = { id: "ppl-reyes", role: "therapist", tenantId: T };

let db: Db;
beforeEach(async () => { db = await createTestDb(); await seed(db); });

const mastery = async () => (await db.select().from(s.brainStates).where(and(eq(s.brainStates.tenantId, T), eq(s.brainStates.learnerId, "liam")))).map((r) => r.masteryLevels);
const attempts = async () => db.select().from(s.auditEvents).where(and(eq(s.auditEvents.tenantId, T), eq(s.auditEvents.action, "dyslexia_attempt"), eq(s.auditEvents.subjectId, "liam")));

describe("RT-04 Reading", () => {
  it("a learner self-tap is practice: brain_states unchanged, no MASTERY_UPDATED", async () => {
    const before = await mastery();
    await recordSpecialNeeds(db, liamSelf, "liam", { mode: "dyslexia", correct: true });
    expect(await mastery()).toEqual(before);
    const events = await db.select().from(s.eventLog).where(eq(s.eventLog.type, "brain.mastery.updated"));
    expect(events.filter((e) => e.source === "special-needs")).toHaveLength(0);
    expect((await attempts()).map((a) => (a.details as { evidence: string }).evidence)).toEqual(["practice"]);
  });

  it("an adult-run attempt is tagged observed and is still audit-only (no scorer input exists)", async () => {
    const before = await mastery();
    await recordSpecialNeeds(db, teacher, "liam", { mode: "dyslexia", correct: true });
    expect(await mastery()).toEqual(before);
    expect((await attempts()).map((a) => (a.details as { evidence: string }).evidence)).toEqual(["observed"]);
  });

  it("serves items in order by practice count, with /sh/ ship at L3", async () => {
    const first = await getSpecialNeeds(db, liamSelf, "liam");
    expect(first!.dyslexia.word).toBe(READING_SEQUENCE[0].word);
    expect(first!.dyslexia.level).toBe("L1");
    let last = first!.dyslexia;
    for (let i = 0; i < PRACTICE_PER_ITEM; i += 1) last = (await recordSpecialNeeds(db, liamSelf, "liam", { mode: "dyslexia", correct: true }))!.dyslexia!;
    expect(last.word).toBe(READING_SEQUENCE[1].word);
    expect(READING_SEQUENCE.find((it) => it.word === "ship")).toMatchObject({ level: "L3", sound: "/sh/" });
  });
});

describe("RT-04 Focus", () => {
  it("getSpecialNeeds creates no ef_plans row and returns no plan", async () => {
    const d = await getSpecialNeeds(db, liamSelf, "liam");
    expect(d!.ef).toBeNull();
    expect(await db.select().from(s.efPlans).where(eq(s.efPlans.learnerId, "liam"))).toHaveLength(0);
    expect((await recordSpecialNeeds(db, liamSelf, "liam", { mode: "ef", step: 1 }))!.ef).toBeNull();
  });

  it("a row matching the old seed reads as no plan and is not deleted", async () => {
    const seedSteps = ["Pick your favorite character", "Write 3 things they did", "Draw your favorite scene", "Read it out loud once"].map((title, i) => ({ n: i + 1, title, time: "5 min", energy: "Low", done: i === 0 }));
    await db.insert(s.efPlans).values({ tenantId: T, learnerId: "liam", title: "Book report", dueLabel: "due Friday", steps: seedSteps });
    expect(isOldSeedPlan({ title: "Book report", dueLabel: "due Friday", steps: seedSteps })).toBe(true);
    expect((await getSpecialNeeds(db, liamSelf, "liam"))!.ef).toBeNull();
    expect(await db.select().from(s.efPlans).where(eq(s.efPlans.learnerId, "liam"))).toHaveLength(1);
  });
});

describe("RT-04 Feelings", () => {
  it("stores a stable code, accepts the legacy label, and refuses unknown values", async () => {
    const r = await recordSpecialNeeds(db, liamSelf, "liam", { mode: "sel", emotion: "Worried" });
    expect(r!.sel!.picked).toBe("worried");
    await recordSpecialNeeds(db, liamSelf, "liam", { mode: "sel", emotion: "tired" });
    await recordSpecialNeeds(db, liamSelf, "liam", { mode: "sel", emotion: "<script>" });
    const rows = await db.select().from(s.selCheckins).where(eq(s.selCheckins.learnerId, "liam"));
    expect(rows.map((row) => row.emotion).sort()).toEqual(["tired", "worried"]);
    expect((await getSpecialNeeds(db, liamSelf, "liam"))!.sel.options.map((o) => o.code)).toEqual(["happy", "calm", "worried", "sad", "frustrated", "tired"]);
  });
});

describe("RT-04 recent check-ins (lead addendum)", () => {
  it("an adult in scope gets recent check-ins newest first as codes; older than 14 days are left out", async () => {
    await db.insert(s.selCheckins).values({ tenantId: T, learnerId: "liam", emotion: "Sad", createdAt: new Date(Date.now() - 20 * 24 * 3600 * 1000) });
    await recordSpecialNeeds(db, liamSelf, "liam", { mode: "sel", emotion: "happy" });
    await new Promise((r) => setTimeout(r, 5));
    await recordSpecialNeeds(db, liamSelf, "liam", { mode: "sel", emotion: "worried" });
    const d = await getSpecialNeeds(db, teacher, "liam");
    expect(d!.recentCheckins!.map((c) => c.code)).toEqual(["worried", "happy"]);
    expect(typeof d!.recentCheckins![0].at).toBe("string");
  });

  it("the learner reading their own data gets no history list", async () => {
    await recordSpecialNeeds(db, liamSelf, "liam", { mode: "sel", emotion: "worried" });
    expect((await getSpecialNeeds(db, liamSelf, "liam"))!.recentCheckins).toBeUndefined();
  });

  it("an adult out of scope is refused", async () => {
    expect(await getSpecialNeeds(db, otherTenantTeacher, "liam")).toBeNull();
  });

  it("RT-04 therapist view: a therapist sees check-ins only for a learner on their caseload", async () => {
    await recordSpecialNeeds(db, liamSelf, "liam", { mode: "sel", emotion: "tired" });
    expect((await getSpecialNeeds(db, therapist, "liam"))!.recentCheckins!.map((c) => c.code)).toEqual(["tired"]);
    expect(await getSpecialNeeds(db, therapist, "maya")).toBeNull();
  });
});
