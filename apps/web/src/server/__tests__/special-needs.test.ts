import { describe, it, expect, beforeEach, afterEach } from "vitest";
import { and, eq } from "drizzle-orm";
import { createTestDb, type Db } from "../db/client";
import { seed } from "../db/seed";
import * as s from "../db/schema";
import { DEFAULT_TENANT_ID as T, type Actor } from "../core/rbac";
import { getSpecialNeeds, recordSpecialNeeds } from "../services/special-needs/service";

const teacher: Actor = { id: "ppl-alvarez", role: "teacher", tenantId: T };
const liamSelf: Actor = { id: "liam", role: "learner", tenantId: T };
const otherLearner: Actor = { id: "zoe", role: "learner", tenantId: T };
const otherTenant: Actor = { id: "ppl-alvarez", role: "teacher", tenantId: "tenant-other" };

let db: Db;
beforeEach(async () => { db = await createTestDb(); await seed(db); });

describe("special-needs sessions", () => {
  it("returns all four intervention modes with real state", async () => {
    const d = await getSpecialNeeds(db, teacher, "liam");
    expect(d).toBeTruthy();
    expect(d!.dyslexia.gate).toBe(80);
    expect(d!.dyslexia.masteryPct).toBe(71); // brain_states reading 0.71
    expect(d!.dyslexia.letters).toEqual(["m", "a", "p"]); // RT-04: first item of the reading sequence
    expect(d!.ef).toBeNull(); // RT-04: no invented plan
    expect(d!.sel.options.length).toBe(6);
    expect(d!.slp.trials).toBe(0);
  });
});

describe("dyslexia (practice only, RT-04)", () => {
  it("a correct blend is recorded as practice and never writes brain_states mastery or MASTERY_UPDATED", async () => {
    const before = await db.select().from(s.brainStates).where(and(eq(s.brainStates.tenantId, T), eq(s.brainStates.learnerId, "liam")));
    for (let i = 0; i < 10; i += 1) await recordSpecialNeeds(db, teacher, "liam", { mode: "dyslexia", correct: true });
    const after = await db.select().from(s.brainStates).where(and(eq(s.brainStates.tenantId, T), eq(s.brainStates.learnerId, "liam")));
    expect(after.map((r) => r.masteryLevels)).toEqual(before.map((r) => r.masteryLevels));
    const r = await recordSpecialNeeds(db, teacher, "liam", { mode: "dyslexia", correct: true });
    expect(r!.dyslexia!.masteryPct).toBe(71);
    const events = await db.select().from(s.eventLog).where(eq(s.eventLog.type, "brain.mastery.updated"));
    expect(events.filter((e) => e.source === "special-needs")).toHaveLength(0);
    expect((await db.select().from(s.auditEvents).where(and(eq(s.auditEvents.tenantId, T), eq(s.auditEvents.action, "dyslexia_attempt")))).length).toBe(11);
  });

  it("an incorrect attempt does not raise mastery", async () => {
    const r = await recordSpecialNeeds(db, teacher, "liam", { mode: "dyslexia", correct: false });
    expect(r!.dyslexia!.masteryPct).toBe(71);
  });
});

describe("SLP (trial-by-trial)", () => {
  const originalSpeechEvalUrl = process.env.SPEECH_EVAL_SVC_URL;
  afterEach(() => {
    if (originalSpeechEvalUrl === undefined) delete process.env.SPEECH_EVAL_SVC_URL;
    else process.env.SPEECH_EVAL_SVC_URL = originalSpeechEvalUrl;
  });

  it("refuses to fabricate a score when no speech-eval backend is configured — no trial row, honest state", async () => {
    delete process.env.SPEECH_EVAL_SVC_URL;
    const r1 = await recordSpecialNeeds(db, teacher, "liam", { mode: "slp" });
    expect(r1!.slp!.trials).toBe(0);
    expect(r1!.slp!.scoringAvailable).toBe(false);
    const r2 = await recordSpecialNeeds(db, teacher, "liam", { mode: "slp" });
    expect(r2!.slp!.trials).toBe(0);
    expect((await db.select().from(s.slpTrials).where(eq(s.slpTrials.learnerId, "liam"))).length).toBe(0);
    // The refusal itself is audited, distinctly from a real trial.
    expect((await db.select().from(s.auditEvents).where(and(eq(s.auditEvents.tenantId, T), eq(s.auditEvents.action, "slp_trial_unavailable")))).length).toBeGreaterThanOrEqual(2);
    expect((await db.select().from(s.auditEvents).where(and(eq(s.auditEvents.tenantId, T), eq(s.auditEvents.action, "slp_trial")))).length).toBe(0);
  });

  it("still refuses (no audio capture exists) even when a speech-eval backend URL is configured", async () => {
    process.env.SPEECH_EVAL_SVC_URL = "https://speech-eval.internal.example";
    const r = await recordSpecialNeeds(db, teacher, "liam", { mode: "slp" });
    expect(r!.slp!.scoringAvailable).toBe(false);
    expect((await db.select().from(s.slpTrials).where(eq(s.slpTrials.learnerId, "liam"))).length).toBe(0);
  });
});

describe("executive function (chunking)", () => {
  it("persists per-step done toggles on an adult-made plan", async () => {
    await db.insert(s.efPlans).values({ tenantId: T, learnerId: "liam", title: "Science poster", dueLabel: "Monday", steps: [{ n: 1, title: "Pick a planet", time: "5 min", energy: "Low", done: false }] });
    const d = await getSpecialNeeds(db, teacher, "liam");
    expect(d!.ef!.steps.every((st) => !st.done)).toBe(true);
    const r = await recordSpecialNeeds(db, teacher, "liam", { mode: "ef", step: 1 });
    expect(r!.ef!.steps.find((st) => st.n === 1)!.done).toBe(true);
    const again = await recordSpecialNeeds(db, teacher, "liam", { mode: "ef", step: 1 });
    expect(again!.ef!.steps.find((st) => st.n === 1)!.done).toBe(false); // toggles back
    expect((await db.select().from(s.efPlans).where(eq(s.efPlans.learnerId, "liam"))).length).toBe(1); // single plan reused
  });
});

describe("SEL (self-reported emotion)", () => {
  it("logs an emotion and returns a dignity-first message", async () => {
    const r = await recordSpecialNeeds(db, teacher, "liam", { mode: "sel", emotion: "Worried" });
    expect(r!.sel!.picked).toBe("worried");
    expect(r!.sel!.messageCode).toBe("calming");
    expect(r!.sel!.message).toMatch(/okay to feel/i);
    expect((await db.select().from(s.selCheckins).where(eq(s.selCheckins.learnerId, "liam"))).length).toBe(1);
  });
});

describe("scope", () => {
  it("a learner reaches only their own session; cross-learner + cross-tenant denied", async () => {
    expect(await getSpecialNeeds(db, liamSelf, "liam")).toBeTruthy();        // self
    expect(await getSpecialNeeds(db, otherLearner, "liam")).toBeNull();      // another learner → denied
    expect(await getSpecialNeeds(db, otherTenant, "liam")).toBeNull();       // cross-tenant → denied
    expect(await recordSpecialNeeds(db, otherLearner, "liam", { mode: "sel", emotion: "Happy" })).toBeNull();
  });
});
